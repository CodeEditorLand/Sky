/**
 * # Sky/Source/Shell/RouteShell/Derive/WorkbenchTypeOf.ts: workbench layout kind of a shell variant.
 *
 * @module Shell/RouteShell/Derive/WorkbenchTypeOf
 */

import type Variant from "../Type/Variant.js";

import type WorkbenchType from "../Type/WorkbenchType.js";

import ShellTable from "../Value/ShellTable.js";

import LayoutOfShape from "./LayoutOfShape.js";

/** Workbench layout kind of a shell variant. */
export default (Variant: Variant): WorkbenchType => {

	return LayoutOfShape(ShellTable[Variant].Shape);
};
