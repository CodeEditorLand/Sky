/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Replay/ScheduleWiringRetry.ts: arms the bounded 250 ms wiring retry timer from the generated backoff policy.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Replay/ScheduleWiringRetry
 */

import {
	ScheduleTimeout,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";
import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import type SkyBridgeInstallSession from "../../Type/SkyBridgeInstallSession.js";
import MaxWiringRetries from "../../Value/MaxWiringRetries.js";
import WiringRetryDelayMilliseconds from "../../Value/WiringRetryDelayMilliseconds.js";
import IncompleteSummary from "./IncompleteSummary.js";

/** Arms the bounded wiring retry timer from the generated backoff policy. */
const ScheduleWiringRetry = (
	Session: SkyBridgeInstallSession,

	Retry: () => Promise<void>,
): void => {
	if (Session.WiringRetryTimer !== undefined) return;

	if (
		Session.FailedChannels.length === 0 &&
		Session.FailedInstallers.length === 0
	) {
		return;
	}

	if (Session.WiringRetriesLeft <= 0) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeReplayEventsFailed,

			`replay skipped: incomplete bridge after ${MaxWiringRetries} wiring retries (${IncompleteSummary(Session)})`,

			{
				Source: "Function/InstallSkyBridge.ts:2298",
				Tag: "sky-bridge",
			},
		);

		return;
	}

	Session.WiringRetriesLeft -= 1;

	Session.WiringRetryTimer = ScheduleTimeout(
		SystemClock,

		() => {
			Session.WiringRetryTimer = undefined;

			void Retry().catch((RetryError) => {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					`wiring retry failed: ${RetryError instanceof Error ? RetryError.message : String(RetryError)}`,

					{
						Source: "Function/InstallSkyBridge.ts:2315",
						Tag: "sky-bridge",
					},
				);
			});
		},

		WiringRetryDelayMilliseconds,
	);
};

export default ScheduleWiringRetry;
