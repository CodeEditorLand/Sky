/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/GetServices.ts: reads `window.__CEL_SERVICES__` and fills canonical service aliases non-destructively.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/GetServices
 */

import { ReadCelService } from "../../../Services.Registry.js";

import type CelServices from "../Type/CelServices.js";

import ServiceAliases from "../Value/ServiceAliases.js";

/** Read `window.__CEL_SERVICES__`, or `null` when `window` is absent or nothing is exposed. */
const GetServices = (): CelServices | null => {
	// SSR safety: `window` is undefined during Astro's pre-render
	// pass. Returning `null` lets every caller keep its existing
	// `if (!Services) return;` early-return contract.
	try {
		if (typeof window === "undefined") return null;
	} catch {
		return null;
	}

	let Bag: Record<string, unknown> | undefined;

	try {
		Bag = ReadCelService();
	} catch {
		return null;
	}

	if (!Bag) return null;

	// Fill canonical aliases non-destructively: an accessor that exposes
	// only `Views`/`Output`/`QuickInput` still answers `ViewsService`,
	// `OutputService`, `QuickInputService`, ... for bridge modules that use
	// the full service name. Existing keys always win.
	try {
		for (const [Alias, Source] of Object.entries(ServiceAliases)) {
			if (Alias === Source) continue;

			if (Bag[Alias] === undefined && Bag[Source] !== undefined) {
				Bag[Alias] = Bag[Source];
			}
		}
	} catch {
		/* frozen/odd bag - the raw keys are still returned */
	}

	return Bag as CelServices;
};
export default GetServices;
