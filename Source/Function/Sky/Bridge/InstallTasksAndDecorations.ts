import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { TauriInvoke } from "../../Polyfill/Tauri.js";

/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations.ts: relays for task, decoration and output-channel events
 *
 * @module Sky/Bridge/InstallTasksAndDecorations
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: registers task execute/terminate handlers, editor decoration create/dispose handlers, and the six `sky://output-channel/<Action>` relays.
 * - Task handlers resolve `ITaskService` from `__CEL_SERVICES__` (`Tasks`, alias `TaskService`) and drive it with the workbench's own shape: `run(task)` / `terminate(task)` over live `Task` instances, resolved through `workbench.action.tasks.runTask` / `workbench.action.tasks.terminate` (the commands the Run Task picker uses) or via `getActiveTasks()` / `tasks()` when no command service is exposed.
 * - Task handlers `MUST` fall back to the `cel:task:execute` / `cel:task:terminate` DOM relay only when no task service (and no command service) is exposed, so an emit before the workbench starts is never lost.
 * - Task completion reporting: the bridge remembers each Mountain run id → `{ name, identifier, source, workbench task id }` in `TaskIdToName`, subscribes to `ITaskService.onDidStateChange` (when exposed) and, on a `processEnded`/`end`/`terminated` event for a remembered task, reports the completion to Mountain through the `customExecutionComplete` Track effect (`DispatchFrontendCommand`) with `{ id }` and `{ exitCode }`. That effect marks the run ended, emits `sky://task/completed` and sends `$onDidEndTaskProcess`/`$onDidEndTask` to Cocoon. Matching prefers the workbench task id and configuration identifier over the name; an ambiguous name shared by two tracked runs is not guessed. The direct `executeTask`/`run` path also reports a finite `ITaskSummary.exitCode` as a fallback; a Mountain id is reported at most once.
 * - `MUST` fan batched decoration payloads out one event per entry and fall back to the bare payload when no `batch` array is present.
 * - The six `sky://output-channel/<Action>` channels relay `cel:output-channel:<Action>` through `SimpleRelay`. They are intentionally forward-compatible listeners with no Mountain emitter and no `SkyEvent` variant; they are registered from a template literal, so `Derive::SkyChannel::Extract` does not record them and they are absent from the generated `SkyChannels.ts` catalog. Add an emitter and a `SkyEvent` variant together before promoting one to the catalog.
 * - The live output hide path is `sky://output/hide` (`SkyEvent.OutputHide`), owned by `InstallEditorAndOutput.ts`; the old `sky://output-channel/hide` special case (which executed `workbench.action.closePanel`) is removed because no emitter ever targeted it.
 * - Decoration create/dispose calls `__CEL_SERVICES__.CodeEditor.registerDecorationType("ext", key, options)` / `removeDecorationType(key)` per entry when available.
 * - Registers one `IDecorationsService` provider (label `Extensions`) whose `provideDecorations(uri)` batches requests through `cocoon:request` `decorations.provide` and maps each `[propagate, tooltip, badge, color]` reply to `{ weight: 10, bubble, tooltip, letter, color }`; file/SCM/document/configuration DOM events and the `sky://decorations/changed` channel fire the provider's `onDidChange`.
 * - `MUST NOT` register `sky://workspace/applyEdit`, `sky://window/showTextDocument`, `sky://webview/dispose`, `sky://webview/message` or `sky://webview/post-message` here; their handlers live in `InstallEditorAndOutput.ts` and `InstallWebView.ts` (mechanism: one owner per channel). `InstallWebView` runs before this installer in `Bridge.ts`, so a duplicate registration here would be skipped by the first-owner-wins guard and the DOM mirror would silently disappear; the webview installer owns both the iframe post and the `cel:webview:*` DOM mirror.
 *
 * ## Limits
 *
 * - Does not verify that a DOM listener exists for any `cel:*` event.
 * - Does not manage webview panels or apply edits; webview message relays live in `InstallWebView.ts`.
 * - Mountain's task run-id is unknown to the workbench: `sky://task/terminate` only carries `{id}`, so the handler remembers `{ name, identifier, source, workbench task id }` seen at execute time in a module-local map and matches active tasks by the workbench id/identifier first, then by name (or by the id itself if it is already a workbench identifier). A terminate for a task started before this module loaded cannot be matched by name; completion reporting does not guess between two tracked runs that share a name.
 * - Awaits the workbench API promise (`executeTask`/`run`/`executeCommand`) and reports a finite `ITaskSummary.exitCode` when the direct path returns one; an undefined exit code leaves completion to `onDidStateChange`. An execute rejection is reported through `ToMountain` and completes the Mountain run with `exitCode: 1` so the run does not stay `running`; a terminate rejection is logged and does not mark the run complete. A failed `DispatchFrontendCommand` is swallowed and the run stays `running` in Mountain state.
 * - Completion reporting is best-effort when the workbench event does not carry the Mountain id: the handler matches the tracked workbench task id/configuration identifier first and falls back to a name only when exactly one tracked run has that name. A task started before this module loaded cannot be matched. The report uses the existing `customExecutionComplete` effect (also recording a `CustomExecutions` row) because Track has no dedicated completion method. Without `onDidStateChange`, only the direct `executeTask`/`run` return path reports, so a task started through `workbench.action.tasks.runTask` is not reported. A terminate reports `exitCode: 0` through the same effect.
 * - Decoration change notifications from the ext host (`MainThreadDecorationsShape.$onDidChange`) are forwarded by Mountain as `sky://decorations/changed` with `{ handle, resources }`; a `null` resource list refreshes every decoration. The provider still refreshes on file/SCM/document events as a fallback.
 *
 * Because: these channel groups share the same "Mountain emits, Sky fans out via CustomEvent" shape.
 */
import { Relay, SimpleRelay, type Handler } from "./Relay.js";

import { ToMountain } from "./Diagnostic.js";

/** Relay each entry of a `{ batch }` payload separately, or the payload itself. */
const DispatchDecorationBatch = (
	DOMEvent: string,

	Payload: { batch?: unknown[] } | unknown,
): void => {

	const Maybe = (Payload as { batch?: unknown[] } | undefined)?.batch;

	if (Array.isArray(Maybe)) {
		for (const Entry of Maybe) {
			Relay(DOMEvent, Entry);
		}
	} else {
		Relay(DOMEvent, Payload);
	}
};

/**
 * Register the task, decoration and output-channel relays.
 */
export default async (Dependencies: {
	Register: (Channel: string, Handler: Handler) => Promise<void>;
}): Promise<void> => {

	const { Register } = Dependencies;

	// ---- File decorations ----
	//
	// Extensions register file decoration providers through
	// `ExtHostDecorations.registerFileDecorationProvider`; Cocoon captures the
	// provider handles in `Protocol/Relay` and `decorations.provide` fans a
	// batch out to them. Registering one workbench provider here makes the
	// Explorer, tabs and breadcrumbs ask for decorations and paint badges,
	// colours and tooltips.
	type PendingDecoration = {
		Id: number;
		Resolve: (Value: any) => void;
		Uri: any;
	};

	const DecorationBatch: PendingDecoration[] = [];

	let DecorationNextId = 1;

	let DecorationFlushTimer: ReturnType<typeof setTimeout> | undefined;

	const SerializeUri = (Uri: any): any => {
		if (!Uri) return undefined;

		if (typeof Uri === "string") return Uri;

		try {
			const Json =
				typeof Uri.toJSON === "function" ? Uri.toJSON() : undefined;

			if (
				Json &&
				Json !== Uri &&
				typeof Json.scheme === "string" &&
				typeof Json.path === "string"
			) {
				return {
					authority: Json.authority ?? "",

					fragment: Json.fragment ?? "",

					path: Json.path,

					query: Json.query ?? "",

					scheme: Json.scheme,
				};
			}
		} catch {}

		if (typeof Uri === "object") {
			return {
				authority: Uri.authority ?? "",

				fragment: Uri.fragment ?? "",

				path: Uri.path ?? "",

				query: Uri.query ?? "",

				scheme: Uri.scheme ?? "file",
			};
		}

		return Uri;
	};

	const DecodeDecoration = (Entry: any): any => {
		if (!Array.isArray(Entry)) return undefined;

		const [Propagate, Tooltip, Badge, Color] = Entry;

		const Decoration: any = {
			bubble: Propagate ?? false,

			weight: 10,
		};

		if (Tooltip !== undefined && Tooltip !== null) {
			Decoration.tooltip =
				typeof Tooltip === "string"
					? Tooltip
					: (Tooltip?.value ?? undefined);
		}

		if (Badge !== undefined && Badge !== null) {
			Decoration.letter = Badge;
		}

		const ColorId = typeof Color === "string" ? Color : Color?.id;

		if (typeof ColorId === "string" && ColorId.length > 0) {
			Decoration.color = ColorId;
		}

		return Decoration;
	};

	const FlushDecorations = (): void => {
		DecorationFlushTimer = undefined;

		if (DecorationBatch.length === 0) return;

		const Batch = DecorationBatch.splice(0);

		void (async () => {
			let Result: any;

			try {
				const Call = TauriInvoke();

				if (typeof Call === "function") {
					Result = await Call("MountainIPCInvoke", {
						method: "cocoon:request",

						params: [
							"decorations.provide",

							{
								requests: Batch.map(({ Id, Uri }) => ({
									id: Id,

									uri: SerializeUri(Uri),
								})),
							},
						],
					});
				}
			} catch {
				Result = undefined;
			}

			for (const { Id, Resolve } of Batch) {
				try {
					Resolve(DecodeDecoration(Result?.[String(Id)]));
				} catch {
					Resolve(undefined);
				}
			}
		})();
	};

	const RegisterDecorationsProvider = (): boolean => {
		try {
			const Services: any = (globalThis as any).__CEL_SERVICES__;

			const Decorations =
				Services?.Decorations ?? Services?.DecorationsService;

			if (
				!Decorations ||
				typeof Decorations.registerDecorationsProvider !== "function"
			) {
				return false;
			}

			if ((globalThis as any).__CEL_DECORATION_PROVIDER__) return true;

			const Listeners = new Set<
				(Uris: any[] | undefined) => void
			>();

			const Provider = {
				label: "Extensions",

				onDidChange: (
					Listener: (Uris: any[] | undefined) => void,
				) => {
					Listeners.add(Listener);

					return {
						dispose: () => {
							Listeners.delete(Listener);
						},
					};
				},

				provideDecorations: (Uri: any, _Token: any) =>
					new Promise((Resolve) => {
						const Id = DecorationNextId++;

						DecorationBatch.push({ Id, Resolve, Uri });

						if (DecorationFlushTimer === undefined) {
							DecorationFlushTimer = setTimeout(
								FlushDecorations,

								0,
							);
						}
					}),
			};

			const Disposable =
				Decorations.registerDecorationsProvider(Provider);

			const Fire = (Uris?: any[]): void => {
				for (const Listener of [...Listeners]) {
					try {
						Listener(Uris);
					} catch {
						/* one listener must not block the rest */
					}
				}
			};

			(globalThis as any).__CEL_DECORATION_PROVIDER__ = {
				Disposable,

				Fire,
			};

			// File/SCM/document events still refresh every decoration as a
			// fallback. The ext host's `onDidChangeFileDecorations` arrives as
			// `sky://decorations/changed` (registered below), which refreshes
			// only the resources the provider reported.
			for (const EventName of [
				"cel:vfs:fileChange",

				"cel:documents:saved",

				"cel:documents:renamed",

				"cel:scm:group-changed",

				"cel:scm:provider:changed",

				"cel:scm:provider:added",

				"cel:scm:provider:removed",

				"cel:extensions:installed",

				"cel:extensions:uninstalled",

				"cel:configuration:changed",

				"cel:workspace:enter",
			]) {
				try {
					document.addEventListener(EventName, () =>
						Fire(undefined),
					);
				} catch {
					/* document may not be available in a worker */
				}
			}

			return true;
		} catch {
			return false;
		}
	};

	const TryRegisterDecorationsProvider = (Attempt: number): void => {
		if (RegisterDecorationsProvider()) return;

		if (Attempt < 10) {
			setTimeout(
				() => TryRegisterDecorationsProvider(Attempt + 1),

				500,
			);
		}
	};

	TryRegisterDecorationsProvider(0);

	await Register("sky://decorations/changed", (Payload: any) => {
		try {
			const Provider: any = (globalThis as any)
				.__CEL_DECORATION_PROVIDER__;

			if (!Provider || typeof Provider.Fire !== "function") return;

			const HasResources =
				Payload &&
				typeof Payload === "object" &&
				Object.prototype.hasOwnProperty.call(Payload, "resources");

			const Raw = HasResources
				? Payload.resources
				: (Payload?.uris ??
					Payload?.Uris ??
					Payload?.Resources ??
					Payload);

			if (Raw === null || Raw === undefined) {
				Provider.Fire(undefined);

				return;
			}

			const Services: any = (globalThis as any).__CEL_SERVICES__;

			const List = (Array.isArray(Raw) ? Raw : [Raw])
				.map((Entry: any) => {
					if (typeof Entry === "string") {
						try {
							return (
								Services?.URI?.parse?.(Entry) ?? Entry
							);
						} catch {
							return Entry;
						}
					}

					try {
						if (
							typeof Services?.URI?.revive === "function"
						) {
							return Services.URI.revive(Entry);
						}

						if (typeof Services?.URI?.from === "function") {
							return Services.URI.from(Entry);
						}
					} catch {}

					return Entry;
				})
				.filter(Boolean);

			Provider.Fire(List);
		} catch {
			/* decoration refresh is best-effort */
		}
	});

	// Tasks - real workbench `ITaskService` calls. The previous
	// `SimpleRelay("cel:task:execute")` / `SimpleRelay("cel:task:terminate")`
	// were inert: nothing in the workbench consumes `cel:task:*` DOM events, so
	// Mountain's `RPC/CocoonService/Task/ExecuteTask.rs` emit never started a
	// task and Run Task silently no-op'd.
	//
	// Stock `ITaskService` has no `executeTask(definition)` / `terminate(id)`:
	// it exposes `run(task)` / `terminate(task)` over live `Task` instances
	// plus `getActiveTasks()` / `tasks()`. Mountain's payload is plain JSON
	// (`{definition,id,name,source}`), so the definition is handed to the
	// workbench's own `workbench.action.tasks.runTask` command, which resolves
	// it into a `Task` through the task resolver before calling `run`. A direct
	// `executeTask(definition)` is preferred when a build exposes one.
	//
	// Terminate only carries `{id}` (Mountain's run-id, unknown to the
	// workbench), so the name seen at execute time is remembered in
	// `TaskIdToName` and used to match the active task; `workbench.action.tasks.terminate`
	// is the fallback command path.
	//
	// The DOM relay survives ONLY as the fallback when no task service (and no
	// command service) is exposed yet.
	/** Identity remembered for one Mountain run id. */
	type TrackedTask = {
		Identifier?: string;
		Name: string;
		Source?: string;
		WorkbenchId?: string;
	};

	const TaskIdToName = new Map<string, TrackedTask>();

	/** Mountain run ids whose completion was already reported to Mountain. */
	const ReportedTaskIds = new Set<string>();

	/** Runs one Mountain Track effect through `DispatchFrontendCommand`. */
	const RunMountainEffect = async (
		Command: string,
		Argument: unknown,
	): Promise<any> => {
		try {
			const Invoke = TauriInvoke();

			if (typeof Invoke !== "function") return undefined;

			return await Invoke("DispatchFrontendCommand", {
				Argument,

				Command,

				argument: Argument,

				command: Command,
			});
		} catch {
			return undefined;
		}
	};

	/** Reports one workbench task's completion to Mountain, at most once. */
	const ReportTaskCompletion = async (
		MountainID: string,

		ExitCode: number,
	): Promise<void> => {
		if (!MountainID || ReportedTaskIds.has(MountainID)) return;

		ReportedTaskIds.add(MountainID);

		const Numeric = Number(MountainID);

		await RunMountainEffect("customExecutionComplete", [
			{
				_id: `task-${MountainID}`,

				id: Number.isFinite(Numeric) ? Numeric : MountainID,

				taskId: `task-${MountainID}`,
			},

			{ exitCode: Number.isFinite(ExitCode) ? ExitCode : 0 },
		]);
	};

	/** Finds the Mountain run id remembered for a workbench task event. */
	const MountainIDOfTaskEvent = (Event: any): string | undefined => {
		const TaskID = String(Event?.taskId ?? Event?.__task?.id ?? "");

		const Name = String(
			Event?.taskName ??
				Event?.__task?.configurationProperties?.name ??
				Event?.__task?.name ??
				"",
		);

		const Identifier = String(
			Event?.__task?.configurationProperties?.identifier ?? "",
		);

		const NameMatches: string[] = [];

		for (const [ID, Tracked] of TaskIdToName) {
			if (
				TaskID &&
				(ID === TaskID || Tracked.WorkbenchId === TaskID)
			) {
				return ID;
			}

			if (Identifier && Tracked.Identifier === Identifier) return ID;

			if (Name && Tracked.Name === Name) NameMatches.push(ID);
		}

		if (NameMatches.length === 1) return NameMatches[0];

		return undefined;
	};

	/** Records the live workbench task id/identifier for one Mountain run. */
	const RememberWorkbenchTask = (MountainID: string, Task: any): void => {
		const Tracked = TaskIdToName.get(MountainID);

		if (!Tracked || !Task) return;

		const WorkbenchID = String(Task?.id ?? "");

		if (WorkbenchID) Tracked.WorkbenchId = WorkbenchID;

		const Identifier = String(
			Task?.configurationProperties?.identifier ?? "",
		);

		if (Identifier) Tracked.Identifier = Identifier;
	};

	let TaskStateSubscribed = false;

	/** Subscribes once to the workbench task state feed when it is exposed. */
	const EnsureTaskStateSubscription = (Tasks: any): void => {
		if (TaskStateSubscribed) return;

		if (typeof Tasks?.onDidStateChange !== "function") return;

		TaskStateSubscribed = true;

		try {
			Tasks.onDidStateChange((Event: any) => {
				const Kind = String(Event?.kind ?? "");

				if (
					Kind !== "processEnded" &&
					Kind !== "end" &&
					Kind !== "terminated"
				) {
					return;
				}

				const ID = MountainIDOfTaskEvent(Event);

				if (!ID) return;

				void ReportTaskCompletion(
					ID,

					Number(Event?.exitCode ?? 0),
				);
			});
		} catch {
			/* state feed unavailable; the direct return path still reports */
		}
	};

	const ResolveTaskServices = (): { Commands: any; Tasks: any } => {
		const Services = (globalThis as any).__CEL_SERVICES__ satisfies any;

		return {
			Commands: Services?.Commands,

			Tasks: Services?.Tasks ?? Services?.TaskService,
		};
	};

	/** Does this live `Task` answer to `Key` (name, identifier or id)? */
	const MatchesTask = (Task: any, Key: string): boolean => {
		const Properties = Task?.configurationProperties ?? {};

		return (
			String(Task?.id ?? "") === Key ||
			String(Task?.name ?? "") === Key ||
			String(Properties.name ?? "") === Key ||
			String(Properties.identifier ?? "") === Key
		);
	};

	/** Find a live `Task` matching `Key` among active, then all, tasks. */
	const FindTask = async (Tasks: any, Key: string): Promise<any> => {
		if (!Key) return undefined;

		for (const Source of ["getActiveTasks", "tasks"]) {
			if (typeof Tasks?.[Source] !== "function") continue;

			try {
				const List: any[] = (await Tasks[Source]()) ?? [];

				const Match = List.find((Task) => MatchesTask(Task, Key));

				if (Match) return Match;
			} catch {
				/* try the next enumeration source */
			}
		}

		return undefined;
	};

	await Register(SkyEvent.TaskExecute, async (Payload: any) => {
		const { Commands, Tasks } = ResolveTaskServices();

		EnsureTaskStateSubscription(Tasks);

		const Definition = Payload?.definition ?? Payload;

		const Name = String(Payload?.name ?? Definition?.name ?? "");

		const Identifier = String(
			Payload?.identifier ??
				Definition?.identifier ??
				Definition?.configurationProperties?.identifier ??
				"",
		);

		const Source = String(Payload?.source ?? Definition?.source ?? "");

		if (Payload?.id !== undefined && Name) {
			TaskIdToName.set(String(Payload.id), {
				Identifier: Identifier || undefined,

				Name,

				Source: Source || undefined,
			});
		}

		if (!Tasks && !Commands) {
			Relay("cel:task:execute", Payload);

			return;
		}

		try {
			if (typeof Tasks?.executeTask === "function") {
				const Summary = await Tasks.executeTask(Definition);

				if (Payload?.id !== undefined) {
					RememberWorkbenchTask(
						String(Payload.id),
						Summary?.task ?? (await FindTask(Tasks, Name)),
					);

					if (typeof Summary?.exitCode === "number") {
						await ReportTaskCompletion(
							String(Payload.id),

							Summary.exitCode,
						);
					}
				}

				return;
			}

			if (typeof Commands?.executeCommand === "function") {
				await Commands.executeCommand(
					"workbench.action.tasks.runTask",

					Name || Definition,
				);

				return;
			}

			// No command service: resolve a live Task instance by name and run it.
			if (typeof Tasks?.run === "function") {
				const Found = await FindTask(Tasks, Name);

				if (Found) {
					if (Payload?.id !== undefined) {
						RememberWorkbenchTask(String(Payload.id), Found);
					}

					const Summary = await Tasks.run(Found);

					if (
						Payload?.id !== undefined &&
						typeof Summary?.exitCode === "number"
					) {
						await ReportTaskCompletion(
							String(Payload.id),

							Summary.exitCode,
						);
					}
				}
			}
		} catch (Error) {
			ToMountain(
				"sky-bridge",

				`[Sky:Tasks] execute failed for run ${String(Payload?.id ?? "")}: ${String(Error)}`,
			);

			if (Payload?.id !== undefined) {
				await ReportTaskCompletion(String(Payload.id), 1);
			}
		}
	});

	await Register(SkyEvent.TaskTerminate, async (Payload: any) => {
		const { Commands, Tasks } = ResolveTaskServices();

		const Id = String(Payload?.id ?? "");

		const Tracked = TaskIdToName.get(Id);

		const Key = Tracked?.Name ?? Id;

		const MatchKeys = [
			Tracked?.WorkbenchId,
			Tracked?.Identifier,
			Tracked?.Name,
			Id,
		].filter((Each): Each is string => typeof Each === "string" && Each.length > 0);

		if (!Tasks && !Commands) {
			Relay("cel:task:terminate", Payload);

			return;
		}

		try {
			if (typeof Tasks?.terminate === "function" && Key) {
				let Active: any;

				for (const MatchKey of MatchKeys) {
					Active = await FindTask(Tasks, MatchKey);

					if (Active) break;
				}

				if (Active) {
					await Tasks.terminate(Active);

					await ReportTaskCompletion(Id, 0);

					TaskIdToName.delete(Id);

					return;
				}
			}

			if (typeof Commands?.executeCommand === "function" && Key) {
				await Commands.executeCommand(
					"workbench.action.tasks.terminate",

					Key,
				);

				await ReportTaskCompletion(Id, 0);

				TaskIdToName.delete(Id);
			}
		} catch (Error) {
			ToMountain(
				"sky-bridge",

				`[Sky:Tasks] terminate failed for run ${Id}: ${String(Error)}`,
			);
		}
	});

	// sky://workspace/applyEdit and sky://window/showTextDocument have real
	// handlers in InstallEditorAndOutput.ts that wire BulkEditService and
	// EditorService. Registering SimpleRelays here caused double-handling:
	// both the DOM relay and the real handler fired on every Mountain emit.

	// Editor decorations - real workbench `ICodeEditorService.registerDecorationType`
	// call. The previous DOM-event-only relay was inert: the workbench never
	// learned the decoration type existed, so when `setDecorationsByType` was
	// later called with the same key, Monaco's renderer had no styling registered
	// and silently rendered nothing. Every extension that uses
	// `createTextEditorDecorationType` (ESLint squiggles, GitLens current-line
	// blame, Error Lens inline messages, Continue inline completions) appeared
	// to no-op.
	//
	// Real registration: pull `ICodeEditorService` from `__CEL_SERVICES__`,
	// call `registerDecorationType("ext", key, options)`. The "ext" description
	// is the standard MainThreadCodeEditors marker so workbench code paths that
	// inspect the parentTypeKey still recognise these as extension-origin.
	await Register(
		SkyEvent.DecorationCreateTextEditorDecorationType,

		(Payload: any) => {
			// Batch may carry many decoration registrations in one tick.
			const Entries: any[] = Array.isArray(Payload?.batch)

				? Payload.batch
				: [Payload];

			const CodeEditor = (
				(globalThis as any).__CEL_SERVICES__ satisfies any
			)?.CodeEditor;

			if (!CodeEditor?.registerDecorationType) {
				DispatchDecorationBatch("cel:decoration:create", Payload);

				return;
			}

			for (const Entry of Entries) {
				try {
					const Key = String(Entry?.key ?? "");

					if (!Key) continue;

					CodeEditor.registerDecorationType(
						"ext",

						Key,

						Entry?.options ?? {},
					);
				} catch {
					/* swallow per-entry - one bad reg mustn't kill the rest */
				}
			}

			DispatchDecorationBatch("cel:decoration:create", Payload);
		},
	);

	await Register(
		SkyEvent.DecorationDisposeTextEditorDecorationType,

		(Payload: any) => {
			const Entries: any[] = Array.isArray(Payload?.batch)

				? Payload.batch
				: [Payload];

			const CodeEditor = (
				(globalThis as any).__CEL_SERVICES__ satisfies any
			)?.CodeEditor;

			if (CodeEditor?.removeDecorationType) {
				for (const Entry of Entries) {
					try {
						const Key = String(Entry?.key ?? "");

						if (Key) CodeEditor.removeDecorationType(Key);
					} catch {
						/* swallow */
					}
				}
			}

			DispatchDecorationBatch("cel:decoration:dispose", Payload);
		},
	);

	// Output-channel lifecycle (6 actions). These are forward-compatible
	// listeners with no Mountain emitter (see Limits); the live hide path is
	// `sky://output/hide` in InstallEditorAndOutput.ts.
	for (const Action of [
		"create",

		"append",

		"clear",

		"show",

		"hide",

		"dispose",
	]) {
		await Register(
			`sky://output-channel/${Action}`,

			SimpleRelay(`cel:output-channel:${Action}`),
		);
	}

	// Webview message, post-message and dispose channels are owned by
	// `InstallWebView.ts` (which posts into the parked workbench webview and
	// dispatches the `cel:webview:*` DOM mirrors). Do not register them here:
	// `Bridge.ts` installs `InstallWebView` first, so a duplicate would be
	// skipped by the first-owner-wins guard.
};
