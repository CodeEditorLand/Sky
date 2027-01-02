/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Channels/Register.ts: registers one channel listener with the one-owner-per-channel guard.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Channels/Register
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import AttachChannel from "./AttachChannel.js";

import CreateSafeHandler from "./CreateSafeHandler.js";

import type SkyBridgeInstallSession from "../../Type/SkyBridgeInstallSession.js";

// One listener per channel: the first registration in this install pass
// owns the channel; later duplicates (e.g. a channel also listed in
// InstallFanOut or in two dedicated installers) are reported and skipped
// so a payload is never handled twice.
/** Registers one channel listener with the one-owner-per-channel guard. */
const Register = async (
	Session: SkyBridgeInstallSession,

	Channel: string,

	Handler: (Payload: any) => void,
): Promise<void> => {
	if (Session.RegisteredChannels.has(Channel)) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`duplicate registration ignored for ${Channel} (one owner per channel)`,

			{
				Source: "Function/InstallSkyBridge.ts:1455",
				Tag: "sky-bridge",
			},
		);

		return;
	}

	const SafeHandler = CreateSafeHandler(Channel, Handler);

	const Attach = async (): Promise<void> =>
		AttachChannel(Session, Channel, SafeHandler);

	Session.ChannelRetries.set(Channel, Attach);

	try {
		await Attach();
	} catch {
		/* already logged and recorded for retry */
	}
};
export default Register;
