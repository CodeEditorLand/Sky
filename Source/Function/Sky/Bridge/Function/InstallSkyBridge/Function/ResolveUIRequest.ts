/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/ResolveUIRequest.ts: resolves one UI request through Mountain's `ResolveUIRequest` command.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/ResolveUIRequest
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import Invoke from "../Value/Invoke.js";

// Resolve one UI request via Mountain's `ResolveUIRequest` Tauri command
// (registered in CommandRegister). Mountain emits
// `sky://ui/show-message-request`, `sky://input-box/show` and
// `sky://quickpick/show` with shape `{ RequestIdentifier, Payload }` and
// waits on a oneshot keyed by RequestIdentifier; the reply must carry the
// exact same identifier.
// Declared here so every listener below can reference it.
const ResolveUIRequest = (
	RequestIdentifier: string,

	Result: unknown,
): Promise<void> =>
	Invoke<void>("ResolveUIRequest", {
		RequestID: RequestIdentifier,
		Result,
	}).catch((Error) => {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`ResolveUIRequest failed reqId=${RequestIdentifier} err=${Error instanceof globalThis.Error ? Error.message : String(Error)}`,

			{
				Source: "Function/InstallSkyBridge.ts:1561",
				Tag: "sky-bridge",
			},
		);
	});

export default ResolveUIRequest;
