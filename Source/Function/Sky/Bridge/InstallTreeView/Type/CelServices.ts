/**
 * # Sky/Source/Function/Sky/Bridge/InstallTreeView/Type/CelServices.ts: workbench services subset used by the tree-view bridge.
 *
 * @module Bridge/InstallTreeView/Type/CelServices
 */

import type CelTreeViewDescriptor from "../Interface/CelTreeViewDescriptor.js";

/** Workbench services subset used by the tree-view bridge. */
export default interface CelServices {

	/** Looks up the live tree view for `viewId`, or returns `null`. */
	TreeViewByViewId?: (viewId: string) => CelTreeViewDescriptor | null;

	[key: string]: unknown;
}
