/**
 * # Sky/Source/Function/Sky/Bridge/InstallTreeView/Function/ApplyTreeViewExpanded.ts: expands or collapses a loaded tree item.
 *
 * @module Bridge/InstallTreeView/Function/ApplyTreeViewExpanded
 */

import type CelTreeViewDescriptor from "../Interface/CelTreeViewDescriptor.js";

import FindTreeItemByHandle from "./FindTreeItemByHandle.js";

/** Expand or collapse a loaded tree item, returning whether it was found. */
export default (
	TreeView: CelTreeViewDescriptor,

	Handle: string,

	Expanded: boolean,
): boolean => {

	const Item = FindTreeItemByHandle(TreeView, Handle);

	if (!Item) return false;

	try {
		if (Expanded) {
			const Result = TreeView.expand?.([Item]);

			if (
				Result &&
				typeof (Result as Promise<unknown>).catch === "function"
			) {
				(Result as Promise<unknown>).catch(() => {});
			}
		} else if (typeof TreeView.tree?.collapse === "function") {
			TreeView.tree?.collapse?.(Item, false);
		}

		return true;
	} catch {
		return false;
	}
};
