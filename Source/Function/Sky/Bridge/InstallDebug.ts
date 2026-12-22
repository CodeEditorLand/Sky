/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallDebug.ts: relays debug and custom-editor channels to `cel:*` DOM events and wires breakpoints to `IDebugService`.
 *
 * ## Contract
 *
 * - `InstallDebug({ Register, GetServices }) -> Promise<void>`: registers `Relays` (extension-host debug reload/close, debug session start/end, console append, DAP message, custom-editor saved) as `SimpleRelay` DOM-event re-dispatchers, then registers the two breakpoint channels.
 * - `sky://debug/addBreakpoints`: dispatches `cel:debug:addBreakpoints` and calls `Services.Debug.addBreakpoints` with workbench `IBreakpoint` shapes (1-based line/column), dropping entries whose URI cannot be parsed.
 * - `sky://debug/removeBreakpoints`: dispatches `cel:debug:removeBreakpoints` and calls `Services.Debug.removeBreakpoints` with the model breakpoints whose `uri.toString()` matches a payload URI.
 * - MUST NOT add the breakpoint channels to `Relays`: they have dedicated handlers, and registering both would dispatch the DOM event twice.
 * - Emitter provenance: `addBreakpoints`, `removeBreakpoints` and `consoleAppend` are emitted by Vine's `Server/Notification/DebugLifecycle.rs` (dynamic `format!("sky://debug/{}", ...)`) from Cocoon's `debug.*` notifications, dispatched by `MountainVinegRPCService::send_cocoon_notification`; the empty `EmittedFrom` rows in generated `SkyChannels.ts` are a literal-scanner false negative. Mountain's `sky://debug/breakpointsChanged` is a separate channel relayed in `InstallDeadChannelListeners.ts`, not a replacement for the add/remove listeners.
 * - When `GetServices().Debug` exposes `getViewModel()`, subscribes to `onDidFocusStackFrame` and `onDidFocusThread` and sends `cocoon:request` `debug.focusStackFrame` with the focused `{ kind, threadId, frameId, sessionId }` DTO (or `null` when focus clears), feeding `ExtHostDebugService.$acceptStackFrameFocus`.
 *
 * ## Limits
 *
 * - A missing `Debug` service, missing method or empty breakpoint list is a silent no-op; failures are swallowed.
 * - `removeBreakpoints` matches by URI string only, so every breakpoint in that URI is removed together.
 * - The DAP relay forwards `{ sessionId, message }` unchanged; it does not decode or frame DAP.
 */
import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { TauriInvoke } from "../../Polyfill/Tauri.js";

import { Relay, SimpleRelay, type Handler } from "./Relay.js";

/** Pure DOM-event relays registered before the dedicated breakpoint handlers. */
const Relays: Array<readonly [string, Handler]> = [
	[SkyEvent.ExtHostDebugReload, SimpleRelay("cel:exthost:debug-reload")],

	[SkyEvent.ExtHostDebugClose, SimpleRelay("cel:exthost:debug-close")],

	[SkyEvent.DebugSessionStart, SimpleRelay("cel:debug:sessionStart")],

	[SkyEvent.DebugSessionEnd, SimpleRelay("cel:debug:sessionEnd")],

	// sky://debug/addBreakpoints and removeBreakpoints are NOT in the Relays
	// array: they have dedicated handlers below that wire IDebugService too.
	// Keeping them here caused double-registration: the DOM relay fired AND
	// the real handler fired, double-dispatching cel:debug:addBreakpoints on
	// every emit. Both channels are response-direction emissions from Vine's
	// DebugLifecycle (Cocoon debug.* notifications), distinct from Mountain's
	// sky://debug/breakpointsChanged relayed in InstallDeadChannelListeners.

	// Emitted by Vine's DebugLifecycle from Cocoon's debug.consoleAppend
	// notification; Mountain's DebugProvider forwards raw DAP messages
	// (including output events) on sky://debug/dap-message instead.
	[SkyEvent.DebugConsoleAppend, SimpleRelay("cel:debug:consoleAppend")],

	[SkyEvent.DebugDapMessage, SimpleRelay("cel:debug:dap-message")],

	[SkyEvent.CustomEditorSaved, SimpleRelay("cel:customEditor:saved")],
];

/** Register the debug and custom-editor relays plus the breakpoint handlers. */
export default async (Dependencies: {
	Register: (Channel: string, Handler: Handler) => Promise<void>;

	GetServices: () => Record<string, unknown> | null;
}): Promise<void> => {

	const { Register, GetServices } = Dependencies;

	for (const [Channel, Handle] of Relays) {
		await Register(Channel, Handle);
	}

	// Wire breakpoint changes to the workbench's IDebugService so breakpoint
	// glyphs appear in the Monaco gutter when extensions call
	// `vscode.debug.addBreakpoints()` / `removeBreakpoints()`.
	await Register(SkyEvent.DebugAddBreakpoints, (Payload: any) => {
		Relay("cel:debug:addBreakpoints", Payload);

		try {
			const Services = GetServices();

			const DebugService = (Services as any)?.Debug;

			if (!DebugService?.addBreakpoints) return;

			const Breakpoints = Array.isArray(Payload)

				? Payload
				: (Payload?.breakpoints ?? []);

			if (Breakpoints.length === 0) return;

			// Convert to workbench IBreakpoint shape
			const Bps = Breakpoints.map((B: any) => {
				const URI = (Services as any)?.URI?.parse?.(
					B?.location?.uri ?? B?.uri ?? "",
				);

				return {
					column:
						B?.location?.range?.start?.character != null
							? B.location.range.start.character + 1
							: undefined,
					condition: B?.condition,
					enabled: B?.enabled !== false,
					hitCondition: B?.hitCondition,
					lineNumber:
						B?.location?.range?.start?.line != null
							? B.location.range.start.line + 1
							: (B?.lineNumber ?? 1),
					logMessage: B?.logMessage,
					uri: URI,
				};
			}).filter((B: any) => B.uri);

			if (Bps.length > 0) {
				void DebugService.addBreakpoints(Bps).catch(() => {});
			}
		} catch {
			/* non-fatal */
		}
	});

	await Register(SkyEvent.DebugRemoveBreakpoints, (Payload: any) => {
		Relay("cel:debug:removeBreakpoints", Payload);

		try {
			const DebugService = (GetServices() as any)?.Debug;

			if (!DebugService?.removeBreakpoints) return;

			const Breakpoints = Array.isArray(Payload)

				? Payload
				: (Payload?.breakpoints ?? []);

			if (Breakpoints.length === 0) return;

			// Remove by URI+line matching
			const Existing: any[] =
				DebugService.getModel?.()?.getBreakpoints?.() ?? [];

			const ToRemove = Existing.filter((Bp: any) => {
				return Breakpoints.some((B: any) => {
					const URIStr = B?.location?.uri ?? B?.uri ?? "";

					return Bp.uri?.toString?.() === URIStr;
				});
			});

			if (ToRemove.length > 0) {
				void DebugService.removeBreakpoints(ToRemove).catch(() => {});
			}
		} catch {
			/* non-fatal */
		}
	});

	// ---- Active stack item ----
	// The workbench debug view model owns stack-frame focus. Forward each focus
	// change to the ext host's `$acceptStackFrameFocus` so
	// `vscode.debug.onDidChangeActiveStackItem` fires for extensions.
	try {
		const DebugService: any = (GetServices() as any)?.Debug;

		const ViewModel = DebugService?.getViewModel?.();

		if (
			ViewModel &&
			typeof ViewModel.onDidFocusStackFrame === "function" &&
			typeof ViewModel.onDidFocusThread === "function"
		) {
			const SendFocus = (): void => {
				try {
					const StackFrame = ViewModel.focusedStackFrame;

					const Thread = ViewModel.focusedThread;

					let Focus: any;

					if (StackFrame) {
						Focus = {
							frameId: StackFrame.frameId,

							kind: "stackFrame",

							sessionId: StackFrame.thread?.session?.getId?.(),

							threadId: StackFrame.thread?.threadId,
						};
					} else if (Thread) {
						Focus = {
							kind: "thread",

							sessionId: Thread.session?.getId?.(),

							threadId: Thread.threadId,
						};
					}

					const Inv = TauriInvoke();

					if (typeof Inv !== "function") return;

					void Inv("MountainIPCInvoke", {
						method: "cocoon:request",

						params: [
							"debug.focusStackFrame",

							{ focus: Focus ?? null },
						],
					}).catch(() => {});
				} catch {
					/* non-fatal: focus forwarding must not break the debug UI */
				}
			};

			try {
				ViewModel.onDidFocusStackFrame(SendFocus);
			} catch {
				/* swallow */
			}

			try {
				ViewModel.onDidFocusThread(SendFocus);
			} catch {
				/* swallow */
			}
		}
	} catch {
		/* non-fatal: Debug service may not be exposed yet */
	}
};
