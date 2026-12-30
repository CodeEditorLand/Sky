/**
 * # Sky/Source/Function/Sky/Bridge/InstallTreeView/Function/SetTreeViewSelection.ts: selects the loaded items matching handles.
 *
 * @module Bridge/InstallTreeView/Function/SetTreeViewSelection
 */

import type CelTreeViewDescriptor from "../Interface/CelTreeViewDescriptor.js";

import FindTreeItemByHandle from "./FindTreeItemByHandle.js";

/** Select the loaded items matching `Handles`, returning whether any matched. */
export default (
	TreeView: CelTreeViewDescriptor,

	Handles: readonly string[],
): boolean => {

	const Items = Handles.map((Handle) =>
		FindTreeItemByHandle(TreeView, Handle),
	).filter((Item) => Item !== undefined);

	if (Items.length === 0 || typeof TreeView.setSelection !== "function") {
		return false;
	}

	try {
		TreeView.setSelection(Items);

		return true;
	} catch {
		return false;
	}
};
