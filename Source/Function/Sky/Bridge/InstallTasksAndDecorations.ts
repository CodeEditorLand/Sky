import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { HostInvoke } from "../../Polyfill/Host.js";

/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations.ts: relays for decoration and output-channel events
 *
 * @module Sky/Bridge/InstallTasksAndDecorations
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: registers editor decoration create/dispose handlers and the six `sky://output-channel/<Action>` relays.
 * - `sky://task/execute` and `sky://task/terminate` listeners are removed: those wires had no live emitter (the legacy `RPC/CocoonService/Task` handlers were unreachable). Mountain's Track task flow executes local/reverse tasks itself and reports start/end to Cocoon plus `sky://task/completed`; workbench-started tasks are not forwarded to Mountain (see Limits).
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
 * - Workbench-started tasks are not reported to Mountain: `__CEL_SERVICES__.TaskService` / `Tasks` (the exposed `ITaskService`) only offers `onDidStateChange: Event<ITaskEvent>` (`Start`, `ProcessStarted`, `ProcessEnded`, `End`, `Terminated`, ...); it has no `onDidStartTask` / `onDidEndTask`, and Sky does not subscribe to it. Mountain has no task start/end route from Sky (`Track/Effect/CreateEffectForRequest/Task/Execution/SpawnLocalTask.rs` sends `$onDidStartTask` / `$onDidEndTask` only for tasks it executes itself), so tasks the user starts through the workbench `ITaskService` do not reach Cocoon's `tasks.onDidStartTask` / `onDidEndTask` or Mountain's task state. `sky://task/completed` is relayed only to the `cel:task:completed` DOM event. Wiring this needs a Sky `ITaskService.onDidStateChange` listener plus a Mountain task effect/route that updates task state and forwards the ext-host notifications.
 * - Decoration change notifications from the ext host (`MainThreadDecorationsShape.$onDidChange`) are forwarded by Mountain as `sky://decorations/changed` with `{ handle, resources }`; a `null` resource list refreshes every decoration. The provider still refreshes on file/SCM/document events as a fallback.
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
				const Call = HostInvoke();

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

			const Listeners = new Set<(Uris: any[] | undefined) => void>();

			const Provider = {
				label: "Extensions",

				onDidChange: (Listener: (Uris: any[] | undefined) => void) => {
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
					document.addEventListener(EventName, () => Fire(undefined));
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
							return Services?.URI?.parse?.(Entry) ?? Entry;
						} catch {
							return Entry;
						}
					}

					try {
						if (typeof Services?.URI?.revive === "function") {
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

	// `sky://task/execute` and `sky://task/terminate` were dead channels: their
	// only emitters were the legacy unreachable typed gRPC handlers under
	// `RPC/CocoonService/Task/`, while the live Track task flow executes
	// local/reverse tasks in Mountain and reports completion through
	// `sky://task/completed` (relayed by `InstallDeadChannelListeners`). Both
	// listeners were removed together with their SkyEvent entries and catalog
	// rows; every catalog row now has a live emitter and every listener a
	// producer. Workbench-started tasks through `ITaskService` are not
	// forwarded to Mountain (see Limits).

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
