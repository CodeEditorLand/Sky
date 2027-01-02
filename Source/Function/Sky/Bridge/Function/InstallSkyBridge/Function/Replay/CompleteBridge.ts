/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Replay/CompleteBridge.ts: runs the replay drain once when the bridge is complete.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Replay/CompleteBridge
 */

import type SkyBridgeInstallSession from "../../Type/SkyBridgeInstallSession.js";
import Invoke from "../../Value/Invoke.js";

/** Runs the replay drain once when the bridge is complete. */
const CompleteBridge = async (
	Session: SkyBridgeInstallSession,
): Promise<void> => {
	if (Session.Replayed) return;

	if (
		Session.FailedChannels.length > 0 ||
		Session.FailedInstallers.length > 0
	)
		return;

	Session.Replayed = true;

	await (await import("../../../../ReplayEvents.js")).default(Invoke);
};

export default CompleteBridge;
