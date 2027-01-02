/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Channels/HandleTreeViewReveal.ts: opens a tree view and relays `cel:tree-view:reveal` for tree-view reveal.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Channels/HandleTreeViewReveal
 */

import Relay from "../../../../Relay/Function/Relay.js";
import GetServices from "../GetServices.js";

// ---- Tree view reveal ----
// Extension calls `treeView.reveal(element)` → Mountain emits this →
// Sky opens the view, focusing it when `options.focus` is set, and
// relays `cel:tree-view:reveal` so `InstallTreeView` scrolls to the
// requested item. Registered before the sub-installers: the first
// registration owns the channel (InstallSimpleRelays still lists
// TreeViewReveal as a DOM relay; the dedupe guard skips that duplicate).
/** Opens a tree view and relays `cel:tree-view:reveal` for tree-view reveal. */
const HandleTreeViewReveal = (Payload: any): void => {
	try {
		const ViewID = Payload?.viewId ?? "";

		if (!ViewID) return;

		// Open the view (makes it visible if it's collapsed)
		const ViewsService = GetServices()?.Views;

		if (typeof ViewsService?.openView === "function") {
			const Result = ViewsService.openView(
				ViewID,

				!!Payload?.options?.focus,
			);

			if (
				Result !== null &&
				Result !== undefined &&
				typeof (Result as { catch?: unknown }).catch === "function"
			) {
				(Result as { catch: (Handler: () => void) => unknown }).catch(
					() => {},
				);
			}
		}
	} catch {
		/* swallow - non-fatal */
	}

	try {
		Relay("cel:tree-view:reveal", Payload);
	} catch {
		/* DOM relay is best-effort */
	}
};

export default HandleTreeViewReveal;
