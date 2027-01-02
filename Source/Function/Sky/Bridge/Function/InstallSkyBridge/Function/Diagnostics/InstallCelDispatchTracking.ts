/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Diagnostics/InstallCelDispatchTracking.ts: hydrates the `cel:*` consumer tracker at idle time.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Diagnostics/InstallCelDispatchTracking
 */

import Invoke from "../../Value/Invoke.js";
import SkyBridgeState from "../../Value/SkyBridgeState.js";

// Diagnostics-only chunk - hydrated at idle time from
// `_InstallSkyBridgeOnce` so the dynamic import stays off the boot
// waterfall. The placeholder pair above keeps dispatch sites working
// (no consumer tracking, no log) until hydration completes.
const InstallCelDispatchTracking = async (): Promise<void> => {
	// Consumer-presence tracking patches `document.addEventListener` globally to
	// answer "did anyone subscribe to this cel:* event?". That is a Probe
	// instrument, not product behaviour: a Release must not intercept a DOM
	// method to record observations nobody reads. Returning here also lets Vite
	// drop the tracking chunk; `_CelDispatchLog` keeps its no-op placeholder and
	// the fan-out log degrades to `consumer-present=?`.
	// Static member read: Vite replaces `import.meta.env.PROD` with a boolean
	// literal, so a Release bundle drops the tracking chunk below.
	if (typeof import.meta.env === "object" && import.meta.env.PROD === true)
		return;

	const Tracking = (
		await import("../../../../CelDispatchTracking.js")
	).default(Invoke);

	SkyBridgeState.CelConsumers = {
		has: (T: string) => Tracking.HasConsumer(T),
	};

	SkyBridgeState.CelDispatchLog = Tracking.Log;
};

export default InstallCelDispatchTracking;
