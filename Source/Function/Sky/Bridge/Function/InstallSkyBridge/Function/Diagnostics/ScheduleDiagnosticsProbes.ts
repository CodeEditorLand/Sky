/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Diagnostics/ScheduleDiagnosticsProbes.ts: schedules the diagnostics-only probes at idle time.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Diagnostics/ScheduleDiagnosticsProbes
 */

import {
	ScheduleTimeout,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";

import InstallCelDispatchTracking from "./InstallCelDispatchTracking.js";

import InstallProbeServices from "./InstallProbeServices.js";

// Diagnostics-only modules (consumer tracking + services probe) are
// deferred to idle time so their chunks never sit on the boot
// waterfall.
export default (): void => {
	const InstallDiagnosticsProbes = (): void => {
		void InstallCelDispatchTracking().catch(() => {});

		void InstallProbeServices().catch(() => {});
	};

	if (typeof requestIdleCallback === "function") {
		requestIdleCallback(() => InstallDiagnosticsProbes());
	} else {
		ScheduleTimeout(SystemClock, InstallDiagnosticsProbes, 0);
	}
};
