/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Channels/HandleTreeViewRefresh.ts: refreshes a tree view and relays `cel:tree-view:refresh` for tree-view refresh.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Channels/HandleTreeViewRefresh
 */

import Relay from "../../../../Relay/Function/Relay.js";
import GetServices from "../GetServices.js";

// ---- Tree view refresh ----
// Extension fired `_onDidChangeTreeData.fire(element)` to invalidate
// its tree. Cocoon forwarded this through Mountain → `sky://tree-view/refresh`.
// We use `TreeViewByViewID` to look up the workbench's `ITreeView` and
// call its `refresh(element)` method - that triggers a fresh
// `getChildren()` round-trip back to the extension.
//
// Element identity isn't preserved across the IPC boundary, so the
// listener always issues a full refresh (`refresh()` with no element);
// element-specific refreshes degrade to that same full refresh.
/** Refreshes a tree view and relays `cel:tree-view:refresh` for tree-view refresh. */
const HandleTreeViewRefresh = (Payload: any): void => {
	try {
		const ViewID = Payload?.viewId ?? "";

		if (!ViewID) return;

		const TreeView = GetServices()?.TreeViewByViewID?.(ViewID);

		if (TreeView && typeof TreeView.refresh === "function") {
			try {
				// `ITreeView.refresh(elements?)`: passing undefined
				// refreshes the entire tree. Element-by-element refresh
				// requires cross-process element identity (TreeItemDTO
				// → element), which we don't currently round-trip.
				void TreeView.refresh();
			} catch {
				/* refresh can fail mid-shutdown - swallow */
			}
		}
	} catch {
		/* swallow */
	}

	try {
		Relay("cel:tree-view:refresh", Payload);
	} catch {
		/* DOM mirror is best-effort */
	}
};

export default HandleTreeViewRefresh;
