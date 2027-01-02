/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/ModelContent/NormalizeChanges.ts: normalises a list of Monaco changes, dropping non-objects.
 *
 * @module Bridge/InstallEditorOperations/Function/ModelContent/NormalizeChanges
 */

import NormalizeChange from "./NormalizeChange.js";

/** Normalises a list of Monaco changes, dropping non-objects. */
export default (Changes: any): any[] =>
	Array.isArray(Changes)
		? Changes.filter(
				(Change) =>
					Change && typeof Change === "object",
			).map(NormalizeChange)
		: [];
