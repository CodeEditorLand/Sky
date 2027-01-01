/**
 * # Sky/Source/Shell/RouteShell/Derive/RouteOfShell.ts: representative Wind route id of a shell variant.
 *
 * @module Shell/RouteShell/Derive/RouteOfShell
 */

import type Variant from "../Type/Variant.js";

import ShellTable from "../Value/ShellTable.js";

/** Representative Wind route id of a shell variant (`ShellTable[Variant].Body.RouteID`). */
export default (Variant: Variant): string => {
	return ShellTable[Variant].Body.RouteID;
};
