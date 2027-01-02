/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Diagnostics/InstallProbeServices.ts: one-shot diagnostic probe of the `__CEL_SERVICES__` shape.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Diagnostics/InstallProbeServices
 */

import GetServices from "../GetServices.js";

// One-shot diagnostic probe of `__CEL_SERVICES__` shape; implementation
// in `Bridge/ProbeServices.ts`. Wires itself onto `cel:services-ready`
// (or fires immediately if services are already ready). Hydrated at
// idle time from `_InstallSkyBridgeOnce` so the diagnostics-only chunk
// stays off the boot waterfall.
const InstallProbeServices = async (): Promise<void> => {
	(await import("../../../../ProbeServices.js")).default(
		() => GetServices() as Record<string, unknown> | null,
	);
};

export default InstallProbeServices;
