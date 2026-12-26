/**
 * # Sky/Source/Workbench/Boot/Function/ResolveInstalledHost.ts: reads the installed route-selected host.
 *
 * @module Workbench/Boot/Function/ResolveInstalledHost
 */

import type InstalledHost from "../Type/InstalledHost.js";

/** Read the installed route-selected host, or `undefined` before install. */
export default (): InstalledHost | undefined => {

	try {
		const Host = (
			globalThis as unknown as { __LAND_HOST__?: InstalledHost }
		).__LAND_HOST__;

		return Host && typeof Host.Invoke === "function" ? Host : undefined;
	} catch {
		return undefined;
	}
};
