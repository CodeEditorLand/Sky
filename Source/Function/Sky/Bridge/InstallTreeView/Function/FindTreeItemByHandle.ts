/**
 * # Sky/Source/Function/Sky/Bridge/InstallTreeView/Function/FindTreeItemByHandle.ts: finds a loaded workbench tree item by handle.
 *
 * @module Bridge/InstallTreeView/Function/FindTreeItemByHandle
 */

import type CelTreeViewDescriptor from "../Interface/CelTreeViewDescriptor.js";

/**
 * Find a loaded workbench tree item by its handle.
 *
 * Walks the items the workbench has already loaded (root children plus each
 * item's `children` array the data provider wrapper attaches). Unloaded
 * children are not fetched; reveal/selection of an unloaded item is a no-op.
 */
export default (TreeView: CelTreeViewDescriptor, Handle: string): any => {

	if (!Handle) return undefined;

	const Seen = new Set<unknown>();

	const Stack: Array<{ Item: any; Depth: number }> = [];

	const RootChildren = TreeView.root?.children;

	if (Array.isArray(RootChildren)) {
		for (const Child of RootChildren) Stack.push({ Depth: 0, Item: Child });
	}

	while (Stack.length > 0) {
		const { Item, Depth } = Stack.pop()!;

		if (!Item || typeof Item !== "object" || Seen.has(Item)) continue;

		Seen.add(Item);

		if (String((Item as { handle?: unknown }).handle ?? "") === Handle) {
			return Item;
		}

		if (
			Depth < 32 &&
			Array.isArray((Item as { children?: unknown }).children)
		) {
			for (const Child of (Item as { children: unknown[] }).children) {
				Stack.push({ Depth: Depth + 1, Item: Child });
			}
		}
	}

	return undefined;
};
