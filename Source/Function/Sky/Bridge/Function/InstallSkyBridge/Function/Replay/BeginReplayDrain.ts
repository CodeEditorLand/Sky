/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Replay/BeginReplayDrain.ts: registers the retry-timer cleanup and starts the replay drain or bounded wiring retry.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Replay/BeginReplayDrain
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import type SkyBridgeInstallSession from "../../Type/SkyBridgeInstallSession.js";
import MaxWiringRetries from "../../Value/MaxWiringRetries.js";
import CompleteBridge from "./CompleteBridge.js";
import IncompleteSummary from "./IncompleteSummary.js";
import RetryFailedWiring from "./RetryFailedWiring.js";
import ScheduleWiringRetry from "./ScheduleWiringRetry.js";

// Replay drain - implementation in `Bridge/ReplayEvents.ts`.
//
// Only a complete bridge replays. A channel that failed to register or an
// installer that threw leaves the consumer set partial, and replaying into
// it delivers buffered events to listeners that were never installed while
// reporting a successful boot. Failed wiring is retried on a bounded timer
// so a transient listen()/service failure recovers and then replays.
/** Registers the retry-timer cleanup and starts the replay drain or bounded wiring retry. */
const BeginReplayDrain = async (
	Session: SkyBridgeInstallSession,
): Promise<void> => {
	Session.Cleanups.push(() => {
		if (Session.WiringRetryTimer !== undefined) {
			Session.WiringRetryTimer.Cancel();

			Session.WiringRetryTimer = undefined;
		}
	});

	if (
		Session.FailedChannels.length > 0 ||
		Session.FailedInstallers.length > 0
	) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeReplayEventsFailed,

			`replay deferred: incomplete bridge (${IncompleteSummary(Session)}); retrying up to ${MaxWiringRetries} times`,

			{
				Source: "Function/InstallSkyBridge.ts:2335",
				Tag: "sky-bridge",
			},
		);

		ScheduleWiringRetry(Session, () => RetryFailedWiring(Session));
	} else {
		await CompleteBridge(Session);
	}
};

export default BeginReplayDrain;
