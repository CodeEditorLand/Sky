/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Channels/AttachChannel.ts: attaches one renderer listener and records failure for bounded retry.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Channels/AttachChannel
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { DescriptorForChannel } from "../../../../SurfaceDescriptorBridge.js";

import Renderer from "../../../../Value/Renderer.js";

import type SkyBridgeInstallSession from "../../Type/SkyBridgeInstallSession.js";

/** Attaches one renderer listener and records failure for bounded retry. */
const AttachChannel = async (
	Session: SkyBridgeInstallSession,

	Channel: string,

	SafeHandler: (Payload: any) => void,
): Promise<void> => {
	Session.RegisteredChannels.add(Channel);

	try {
		Session.Cleanups.push(
			await Renderer.Listen<any>(Channel, (Event) =>
				SafeHandler(Event.payload),
			),
		);

		if (Channel.startsWith("sky://") && !DescriptorForChannel(Channel)) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`descriptor-less sky channel registered: ${Channel}`,

				{
					Source: "Function/InstallSkyBridge.ts:descriptor",
					Tag: "sky-bridge",
				},
			);
		}

		Session.DescriptorBridge.MarkRegistered(Channel);

		const FailedAt = Session.FailedChannels.indexOf(Channel);

		if (FailedAt !== -1) Session.FailedChannels.splice(FailedAt, 1);
	} catch (RegisterError) {
		// Tauri's `listen()` can reject if the IPC bridge is torn
		// down mid-install (e.g. window closing during boot). Log
		// and continue - the rest of the bridge install must
		// still complete so other channels work. The failure is
		// recorded so the replay gate can refuse an incomplete set
		// and the bounded retry loop can re-attach the channel.
		RecordDiagnostic(
			DiagnosticEvent.BridgeListenerRegisterFailed,

			`failed to register listener for ${Channel}: ${RegisterError instanceof Error ? RegisterError.message : String(RegisterError)}`,

			{
				Source: "Function/InstallSkyBridge.ts:1520",
				Tag: "sky-bridge",
			},
		);

		if (!Session.FailedChannels.includes(Channel)) {
			Session.FailedChannels.push(Channel);
		}

		Session.RegisteredChannels.delete(Channel);

		throw RegisterError;
	}
};
export default AttachChannel;
