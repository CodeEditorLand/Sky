/**
 * # Sky/Source/Shell/RouteShell/Derive/RoutesServedBy.ts: route ids served by a shell variant.
 *
 * @module Shell/RouteShell/Derive/RoutesServedBy
 */

import type Variant from "../Type/Variant.js";

import ShellTable from "../Value/ShellTable.js";

/** Route ids whose pages include the given shell variant. */
export default (Variant: Variant): readonly string[] => {
	return ShellTable[Variant].Body.Routes;
};
