import { import { CelServiceKey, ReadCelServiceValue, CelServiceKey } from "../../../../../../Services.Registry.js";
	ScheduleTimeout,
	SystemClock,
	type Timer,
} from "@codeeditorland/common/Target/Function/Clock.js";

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { SkyDecorationsAdapter } from "../../../Generated/Bridge/SkyBridgeAdapters/Decorations.js";

import { HostInvoke } from "../../Polyfill/Host.js";

/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations.ts: relays for decoration and output-channel events
 *
 * @module Sky/Bridge/InstallTasksAndDecorations
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: registers editor decoration create/dispose handlers and the six `sky://output-channel/<Action>` relays.
 * - `sky://task/execute` and `sky://task/terminate` listeners are removed: those wires had no live emitter (the legacy `RPC/CocoonService/Task` handlers were unreachable). Mountain's Track task flow executes local/reverse tasks itself and reports start/end to Cocoon plus `sky://task/completed`; workbench-started tasks are forwarded to Cocoon and emit `sky://task/completed` through `InstallTaskService.ts` (see below).
 * - Installs `InstallTaskService.ts` (`InstallTaskServiceBootstrap`) at install: it calls the workbench `ITaskService.registerSupportedExecutions(true, true, true)` and `registerTaskSystem("file", {...})` (which Cocoon sends to `MainThreadTask` but Mountain only stores), releases `ProblemMatcherRegistry.readyPromise` (exposed by `CELExposeAccessor`) after a bounded race because Land never runs the `problemMatchers`/`problemPatterns` extension-point handlers (stock `AbstractTaskService` keeps `_tasksReconnected`/`onDidReconnectToTasks` owned by `Terminal.whenConnected`), wraps `Terminal.createTerminal` so `IShellLaunchConfig.executable`/`args`/`env` reach Mountain's `shellPath`/`shellArgs`/`env`, and subscribes `ITaskService.onDidStateChange` to forward `Start`/`ProcessStarted`/`ProcessEnded`/`End`/`Terminated`/problem-matcher events to Cocoon's `ExtHostTaskService$onDid*` reverse routes and emit `sky://task/completed` on end. `CustomExecutionAccepted`/`CustomExecutionFinished` additionally reserve and end a start through `$onWillStartTask`/`$onDidEndTask` with the reserved `startId`, so extension-provided custom-execution tasks receive their PTY callback and start/end events. That makes `.vscode/tasks.json` shell/process tasks appear in `Tasks: Run Task` / `Run Test Task`, launch their command line in the integrated terminal, and fire `vscode.tasks.onDidStartTask` / `onDidEndTask` plus the `cel:task:completed` DOM relay.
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
 * - Workbench-started tasks execute through the real `ITaskService` / `TerminalTaskSystem` once `InstallTaskService.ts` bootstraps it (see above); their lifecycle reaches Cocoon (`ExtHostTaskService$onDidStartTask` / `$onDidStartTaskProcess` / `$onDidEndTaskProcess` / `$onDidEndTask` / problem matchers) and the renderer's `sky://task/completed` / `cel:task:completed` path. Mountain's own task registry (`ApplicationState.Feature.Tasks`) is not updated by these renderer-side events, and the forwarded `terminalId` is the workbench terminal instance id (Cocoon's terminal map does not know it, so `execution.terminal` is `undefined`); task-specific `env` is forwarded in the launch config but Mountain's `TerminalStateDTO::Create` must parse/apply `env` before the PTY sees it. Only built-in problem matchers are available: `ProblemMatcherRegistry.readyPromise` is released after a bounded race because Land's workbench never runs the `problemMatchers`/`problemPatterns` extension-point handlers, so extension-contributed matchers/patterns are absent.
 * - Decoration change notifications from the ext host (`MainThreadDecorationsShape.$onDidChange`) are forwarded by Mountain as `sky://decorations/changed` with `{ handle, resources }`; a `null` resource list refreshes every decoration. The provider still refreshes on file/SCM/document events as a fallback.
 *
 * Because: these channel groups share the same "Mountain emits, Sky fans out via CustomEvent" shape.
 */
import InstallTaskService from "./InstallTaskService.js";

import { Relay, SimpleRelay, type Handler } from "./Relay.js";

import { CelServiceKey, ReadCelService } from "./Services.Registry.js";

import { ReviveURIOrValue } from "./URI.js";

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

	/**
	 * Stock renderer `MainThreadEditors` / `MainThreadDecorations` already
	 * receives the raw ext-host decoration frames (`$registerTextEditorDecorationType`,
	 * `$removeTextEditorDecorationType`, `$trySetDecorations` and the file
	 * decoration provider calls) when native RPC is active. Keep the bridge's
	 * DOM relays, but do not register a second decoration type or a second
	 * `IDecorationsService` provider on the same workbench services. The
	 * yield decision is the generated `SkyDecorationsAdapter` policy
	 * consequence of the ownership rows, not a hand constant.
	 */
	const NativeExtensionHostOwnsDecorations =
		SkyDecorationsAdapter.NativeExtensionHostOwns();

	// ---- Workbench task service bootstrap ----
	//
	// The workbench `ITaskService` is real but never receives the ext host's
	// `$registerTaskSystem` / `$registerSupportedExecutions` calls (Mountain
	// stores them without forwarding), and its `_runTaskCommand` no-ops until
	// `_tasksReconnected` flips. Install the bootstrap before anything else so
	// `Tasks: Run Task` opens its picker and JSON tasks are considered supported.
	await InstallTaskService({ Register });

	// ---- File decorations ----
	//
	// Extensions register file decoration providers through
	// `ExtHostDecorations.registerFileDecorationProvider`; Cocoon captures the
	// provider handles in `Protocol/Relay` and `decorations.provide` fans a
	// batch out to them. Registering one workbench provider here makes the
	// Explorer, tabs and breadcrumbs ask for decorations and paint badges,
	// colours and tooltips.
	type PendingDecoration = {
		ID: number;

		Resolve: (Value: any) => void;

		URI: any;
	};

	const DecorationBatch: PendingDecoration[] = [];

	let DecorationNextID = 1;

	let DecorationFlushTimer: Timer | undefined;

	const SerializeURI = (URI: any): any => {
		if (!URI) return undefined;

		if (typeof URI === "string") return URI;

		try {
			const JSON =
				typeof URI.toJSON === "function" ? URI.toJSON() : undefined;

			if (
				JSON &&
				JSON !== URI &&
				typeof JSON.scheme === "string" &&
				typeof JSON.path === "string"
			) {
				return {
					authority: JSON.authority ?? "",

					fragment: JSON.fragment ?? "",

					path: JSON.path,

					query: JSON.query ?? "",

					scheme: JSON.scheme,
				};
			}
		} catch {}

		if (typeof URI === "object") {
			return {
				authority: URI.authority ?? "",

				fragment: URI.fragment ?? "",

				path: URI.path ?? "",

				query: URI.query ?? "",

				scheme: URI.scheme ?? "file",
			};
		}

		return URI;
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

		const ColorID = typeof Color === "string" ? Color : Color?.id;

		if (typeof ColorID === "string" && ColorID.length > 0) {
			Decoration.color = ColorID;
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
						method: Channel.CocoonRequest,

						params: [
							"decorations.provide",

							{
								requests: Batch.map(({ ID, URI }) => ({
									id: ID,

									uri: SerializeURI(URI),
								})),
							},
						],
					});
				}
			} catch {
				Result = undefined;
			}

			for (const { ID, Resolve } of Batch) {
				try {
					Resolve(DecodeDecoration(Result?.[String(ID)]));
				} catch {
					Resolve(undefined);
				}
			}
		})();
	};

	const RegisterDecorationsProvider = (): boolean => {
		if (NativeExtensionHostOwnsDecorations) return true;

		try {
			const Services: any = ReadCelService();

			const Decorations =
				ReadCelServiceValue<any>(CelServiceKey.Decorations, Services) ?? ReadCelServiceValue<any>(CelServiceKey.DecorationsService, Services);

			if (
				!Decorations ||
				typeof Decorations.registerDecorationsProvider !== "function"
			) {
				return false;
			}

			if ((globalThis as any).__CEL_DECORATION_PROVIDER__) return true;

			const Listeners = new Set<(URIs: any[] | undefined) => void>();

			const Disposable = Decorations.registerDecorationsProvider({
				label: "Extensions",

				onDidChange: (Listener: (URIs: any[] | undefined) => void) => {
					Listeners.add(Listener);

					return {
						dispose: () => {
							Listeners.delete(Listener);
						},
					};
				},

				provideDecorations: (URI: any, _Token: any) =>
					new Promise((Resolve) => {
						const ID = DecorationNextID++;

						DecorationBatch.push({ ID, Resolve, URI });

						if (DecorationFlushTimer === undefined) {
							DecorationFlushTimer = ScheduleTimeout(
								SystemClock,

								FlushDecorations,

								0,
							);
						}
					}),
			});

			const Fire = (URIs?: any[]): void => {
				for (const Listener of [...Listeners]) {
					try {
						Listener(URIs);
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
			ScheduleTimeout(
				SystemClock,

				() => TryRegisterDecorationsProvider(Attempt + 1),

				500,
			);
		}
	};

	TryRegisterDecorationsProvider(0);

	await Register(SkyEvent.DecorationsChanged, (Payload: any) => {
		try {
			const Provider: any = (globalThis as any)
				.__CEL_DECORATION_PROVIDER__;

			if (!Provider || typeof Provider.Fire !== "function") return;

			const Raw =
				Payload &&
				typeof Payload === "object" &&
				Object.prototype.hasOwnProperty.call(Payload, "resources")
					? Payload.resources
					: (Payload?.uris ??
						Payload?.URIs ??
						Payload?.Resources ??
						Payload);

			if (Raw === null || Raw === undefined) {
				Provider.Fire(undefined);

				return;
			}

			const Services: any = ReadCelService();

			Provider.Fire(
				(Array.isArray(Raw) ? Raw : [Raw])
					.map((Entry: any) => ReviveURIOrValue(Entry, Services))
					.filter(Boolean),
			);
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
	// producer. Workbench-started tasks through `ITaskService` are forwarded
	// to Cocoon by `InstallTaskService.ts` and emit `sky://task/completed`
	// themselves; Mountain's own task registry still does not track them.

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
			if (NativeExtensionHostOwnsDecorations) {
				DispatchDecorationBatch("cel:decoration:create", Payload);

				return;
			}

			// Batch may carry many decoration registrations in one tick.
			const Entries: any[] = Array.isArray(Payload?.batch)
				? Payload.batch
				: [Payload];

			const CodeEditor = ReadCelServiceValue<any>(CelServiceKey.CodeEditor);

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
			if (NativeExtensionHostOwnsDecorations) {
				DispatchDecorationBatch("cel:decoration:dispose", Payload);

				return;
			}

			const Entries: any[] = Array.isArray(Payload?.batch)
				? Payload.batch
				: [Payload];

			const CodeEditor = ReadCelServiceValue<any>(CelServiceKey.CodeEditor);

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
