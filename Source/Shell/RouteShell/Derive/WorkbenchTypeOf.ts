/**
 * # Sky/Source/Shell/RouteShell/Derive/WorkbenchTypeOf.ts: workbench layout kind of a shell variant.
 *
 * @module Shell/RouteShell/Derive/WorkbenchTypeOf
 */

import Row from "../Internal/Row.js";

import type Variant from "../Type/Variant.js";

import type WorkbenchType from "../Type/WorkbenchType.js";

import ShellTable from "../Value/ShellTable.js";

import LayoutOfShape from "./LayoutOfShape.js";

/** Workbench layout kind of a shell variant. */
export default (Variant: Variant): WorkbenchType => {
	return LayoutOfShape(Row(ShellTable[Variant]).Shape);
};
