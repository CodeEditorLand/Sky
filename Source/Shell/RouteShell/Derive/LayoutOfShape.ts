/**
 * # Sky/Source/Shell/RouteShell/Derive/LayoutOfShape.ts: workbench layout kind for a shell shape.
 *
 * @module Shell/RouteShell/Derive/LayoutOfShape
 */

import type ShellRow from "../Type/ShellRow.js";

import type WorkbenchType from "../Type/WorkbenchType.js";

/** Workbench layout kind for a shell variant, derived from its Wind route shape. */
export default (Shape: ShellRow["Shape"]): WorkbenchType => {

	if (Shape.Shell === "Electron" || Shape.Shell === "Tauri")

		return "Electron";

	if (Shape.Shell === "Node") return "Default";

	if (Shape.Shell === "Browser") {
		return Shape.Workbench === "Sky" ? "BrowserProxy" : "Browser";
	}

	return "Default";
};
