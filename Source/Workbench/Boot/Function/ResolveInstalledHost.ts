/**
 * # Sky/Source/Workbench/Boot/Function/ResolveInstalledHost.ts: reads the installed route-selected host.
 *
 * @module Workbench/Boot/Function/ResolveInstalledHost
 */

import ResolveHost from "../../../Function/Sky/Bridge/Function/ResolveHost.js";

import type InstalledHost from "../Type/InstalledHost.js";

/** Read the installed route-selected host, or `undefined` before install. */
export default (): InstalledHost | undefined =>
	ResolveHost() as InstalledHost | undefined;
