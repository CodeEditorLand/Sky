/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Replay/RetryFailedWiring.ts: retries failed channel attaches and installer thunks, then drains replay or re-arms the timer.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Replay/RetryFailedWiring
 */

import type SkyBridgeInstallSession from "../../Type/SkyBridgeInstallSession.js";
import AttemptInstaller from "../Installers/AttemptInstaller.js";
import CompleteBridge from "./CompleteBridge.js";
import ScheduleWiringRetry from "./ScheduleWiringRetry.js";

/** Retries failed channel attaches and installer thunks, then drains replay or re-arms the timer. */
const RetryFailedWiring = async (
	Session: SkyBridgeInstallSession,
): Promise<void> => {
	for (const Channel of [...Session.FailedChannels]) {
		const Attach = Session.ChannelRetries.get(Channel);

		if (!Attach) continue;

		try {
			await Attach();
		} catch {
			/* still failing: remains recorded for the next attempt */
		}
	}

	for (const Name of [...Session.FailedInstallers]) {
		const Run = Session.InstallerRuns.get(Name);

		if (!Run) continue;

		await AttemptInstaller(Session, Name, Run);
	}

	if (
		Session.FailedChannels.length === 0 &&
		Session.FailedInstallers.length === 0
	) {
		await CompleteBridge(Session);

		return;
	}

	ScheduleWiringRetry(Session, () => RetryFailedWiring(Session));
};

export default RetryFailedWiring;
