import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { TauriInvoke } from "../../Polyfill/Tauri.js";

/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations.ts: relays for task, decoration, output-channel and webview-message events
 *
 * @module Sky/Bridge/InstallTasksAndDecorations
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: registers task execute/terminate handlers, editor decoration create/dispose handlers, the six `sky://output-channel/<Action>` relays, and the webview message relays.
 * - Task handlers resolve `ITaskService` from `__CEL_SERVICES__` (`Tasks`, alias `TaskService`) and drive it with the workbench's own shape: `run(task)` / `terminate(task)` over live `Task` instances, resolved through `workbench.action.tasks.runTask` / `workbench.action.tasks.terminate` (the commands the Run Task picker uses) or via `getActiveTasks()` / `tasks()` when no command service is exposed.
 * - Task handlers `MUST` fall back to the `cel:task:execute` / `cel:task:terminate` DOM relay only when no task service (and no command service) is exposed, so an emit before the workbench starts is never lost.
 * - `MUST` fan batched decoration payloads out one event per entry and fall back to the bare payload when no `batch` array is present.
 * - The six `sky://output-channel/<Action>` channels relay `cel:output-channel:<Action>`; `hide` also executes `workbench.action.closePanel` through `__CEL_SERVICES__.Commands` so the Output panel closes instead of only mirroring the event.
 * - Decoration create/dispose calls `__CEL_SERVICES__.CodeEditor.registerDecorationType("ext", key, options)` / `removeDecorationType(key)` per entry when available.
 * - Registers one `IDecorationsService` provider (label `Extensions`) whose `provideDecorations(uri)` batches requests through `cocoon:request` `decorations.provide` and maps each `[propagate, tooltip, badge, color]` reply to `{ weight: 10, bubble, tooltip, letter, color }`; file/SCM/document/configuration DOM events and the optional `sky://decorations/changed` channel fire the provider's `onDidChange`.
 * - `MUST NOT` register `sky://workspace/applyEdit`, `sky://window/showTextDocument` or `sky://webview/dispose` here; their handlers live in `InstallEditorAndOutput.ts` and `InstallWebView.ts` (mechanism: one owner per channel).
 *
 * ## Limits
 *
 * - Does not verify that a DOM listener exists for any `cel:*` event.
 * - Does not manage webview panels or apply edits; it only relays them.
 * - Mountain's task run-id is unknown to the workbench: `sky://task/terminate` only carries `{id}`, so the handler remembers the name seen at execute time in a module-local map and matches active tasks by that name (or by the id itself if it is already a workbench identifier). A terminate for a task started before this module loaded cannot be matched by name.
 * - Does not await task completion or report task failures back to Mountain; `ITaskService.run` rejections are swallowed.
 * - Decoration change notifications from the ext host (`MainThreadDecorationsShape.$onDidChange`) are not forwarded by Mountain; the provider refreshes on file/SCM/document events instead.
 *
 * Because: these channel groups share the same "Mountain emits, Sky fans out via CustomEvent" shape.
 */
import { Relay, SimpleRelay, type Handler } from "./Relay.js";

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
 * Register the task, decoration, output-channel and webview-message relays.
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

			// The ext host's `onDidChangeFileDecorations` is not forwarded to
			// Sky; refresh on the events that change file decorations instead.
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
	const TaskIdToName = new Map<string, string>();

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

		const Definition = Payload?.definition ?? Payload;

		const Name = String(Payload?.name ?? Definition?.name ?? "");

		if (Payload?.id !== undefined && Name) {
			TaskIdToName.set(String(Payload.id), Name);
		}

		if (!Tasks && !Commands) {
			Relay("cel:task:execute", Payload);

			return;
		}

		try {
			if (typeof Tasks?.executeTask === "function") {
				await Tasks.executeTask(Definition);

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

				if (Found) await Tasks.run(Found);
			}
		} catch {
			/* swallow - one bad task mustn't kill the bridge */
		}
	});

	await Register(SkyEvent.TaskTerminate, async (Payload: any) => {
		const { Commands, Tasks } = ResolveTaskServices();

		const Id = String(Payload?.id ?? "");

		const Key = TaskIdToName.get(Id) ?? Id;

		if (!Tasks && !Commands) {
			Relay("cel:task:terminate", Payload);

			return;
		}

		try {
			if (typeof Tasks?.terminate === "function" && Key) {
				const Active = await FindTask(Tasks, Key);

				if (Active) {
					await Tasks.terminate(Active);

					TaskIdToName.delete(Id);

					return;
				}
			}

			if (typeof Commands?.executeCommand === "function" && Key) {
				await Commands.executeCommand(
					"workbench.action.tasks.terminate",

					Key,
				);

				TaskIdToName.delete(Id);
			}
		} catch {
			/* swallow - one bad terminate mustn't kill the bridge */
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

	// Output-channel lifecycle (6 actions).
	for (const Action of [
		"create",

		"append",

		"clear",

		"show",

		"hide",

		"dispose",
	]) {
		if (Action === "hide") {
			await Register(
				"sky://output-channel/hide",

				(Payload: any) => {
					try {
						const Commands = (
							globalThis as any
						).__CEL_SERVICES__?.Commands;

						if (
							typeof Commands?.executeCommand === "function"
						) {
							const Result = Commands.executeCommand(
								"workbench.action.closePanel",
							) as Promise<unknown> | undefined;

							if (
								Result &&
								typeof Result.catch === "function"
							) {
								Result.catch(() => {});
							}
						}
					} catch {
						/* output panel may already be closed */
					}

					Relay("cel:output-channel:hide", Payload);
				},
			);

			continue;
		}

		await Register(
			`sky://output-channel/${Action}`,

			SimpleRelay(`cel:output-channel:${Action}`),
		);
	}

	// Webview message + dispose relays. The `panelId, method, params`
	// shape comes from the workbench-RPC path
	// (`RPC/CocoonService/mod.rs::webview.postMessage`); the raw
	// extension `postMessage` path emits `{ handle, message }` on the
	// kebab-case channel.
	await Register(
		SkyEvent.WebviewMessage,

		({ panelId, method, params }: any) => {
			Relay("cel:webview:message", { method, panelId, params });
		},
	);

	await Register("sky://webview/post-message", ({ handle, message }: any) => {
		Relay("cel:webview:post-message", { handle, message });
	});

	// sky://webview/dispose is handled in InstallWebView.ts with the real
	// panel cleanup. A DOM-relay duplicate here caused double-disposal.
};
