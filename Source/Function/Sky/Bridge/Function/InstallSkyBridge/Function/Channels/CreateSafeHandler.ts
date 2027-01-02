/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Channels/CreateSafeHandler.ts: wraps one channel handler in the try/catch boundary and DOM mirror.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Channels/CreateSafeHandler
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { ConsumeFromPayload as ConsumeTraceparent } from "../../../../../../../Workbench/Electron/Traceparent/Bridge.js";
import Relay from "../../../../Relay/Function/Relay.js";
import DOMMirrorChannels from "../../Value/DOMMirrorChannels.js";

/** Wraps one channel handler in the try/catch boundary and DOM mirror. */
const CreateSafeHandler = (
	Channel: string,

	Handler: (Payload: any) => void,
): ((Payload: any) => void) => {
	// Centralized try/catch wrapper: a single bad handler must not
	// crash the Tauri listener loop, which would silently
	// disconnect future events on the same channel. Stock VS
	// Code's Emitter wraps each subscriber's call in a try/catch
	// for the same reason - one buggy listener should never
	// silence its peers.
	const MirrorEvent = DOMMirrorChannels[Channel];

	const SafeHandler = (Payload: any): void => {
		// Dev-only W3C trace-context ingress: register a `_traceparent`
		// carried by a Mountain event (stripping it before the handler sees
		// the payload) so later Sky→Mountain calls can continue the trace.
		const CleanPayload = ConsumeTraceparent(Payload);

		try {
			Handler(CleanPayload);
		} catch (HandlerError) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeHandlerFailed,

				`handler for ${Channel} threw: ${HandlerError instanceof Error ? HandlerError.message : String(HandlerError)}`,

				{
					Source: "Function/InstallSkyBridge.ts:1481",
					Tag: "sky-bridge",
				},
			);
		}

		// The DOM mirror is independent of the workbench handler: a
		// throwing service call must not silence the `cel:*` event (and
		// vice versa). A mirror failure is swallowed.
		if (MirrorEvent) {
			try {
				Relay(MirrorEvent, CleanPayload);
			} catch {
				/* DOM mirror is best-effort */
			}
		}
	};

	return SafeHandler;
};

export default CreateSafeHandler;
