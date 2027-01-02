/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/TreeView/InstallTreeViewDOM.ts: DOM half of the tree-view bridge: attaches toolbar options and the drag/drop controller.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/TreeView/InstallTreeViewDOM
 */

import {
	CreateKeyedRetryQueue,
	SERVICES_READY_EVENT,
} from "../../../../ServiceReadiness.js";

import GetServices from "../GetServices.js";

import type CelTreeViewOptions from "../../Type/CelTreeViewOptions.js";

import ApplyTreeViewOptions from "./ApplyTreeViewOptions.js";

/**
 * DOM half of the tree-view bridge: `cel:tree-view:create` carries the
 * `$registerTreeViewDataProvider` options (`{ viewId, options }`, or
 * `{ views: [...] }` in a batch). The dedicated `InstallTreeView` installer
 * attaches the data provider; this listener attaches the drag/drop controller
 * and the toolbar/selection options before that provider is set, and clears
 * the controller on `cel:tree-view:dispose`.
 */
const InstallTreeViewDOM = (): (() => void) => {
	if (typeof document === "undefined") return () => {};

	/** Create options whose view was not resolvable yet, retried until it is. */
	const PendingOptions = CreateKeyedRetryQueue<CelTreeViewOptions>({
		Events: [SERVICES_READY_EVENT],

		TryApply: (ViewID, Options) => ApplyTreeViewOptions(ViewID, Options),
	});

	const OnCreate = (Event: Event): void => {
		try {
			const Detail = (Event as CustomEvent).detail as any;

			const Entries: any[] = Array.isArray(Detail?.views)
				? Detail.views
				: [Detail];

			for (const Entry of Entries) {
				const ViewID = String(Entry?.viewId ?? "");

				if (!ViewID) continue;

				const Options = (Entry?.options ?? {}) as CelTreeViewOptions;

				if (!ApplyTreeViewOptions(ViewID, Options)) {
					PendingOptions.Set(ViewID, Options);
				} else {
					PendingOptions.Delete(ViewID);
				}
			}
		} catch {
			/* never throw from a DOM listener */
		}
	};

	const OnDispose = (Event: Event): void => {
		try {
			const Detail = (Event as CustomEvent).detail as
				{ viewId?: string } | undefined;

			const ViewID = String(Detail?.viewId ?? "");

			if (!ViewID) return;

			PendingOptions.Delete(ViewID);

			const TreeView = GetServices()?.TreeViewByViewID?.(ViewID);

			if (TreeView && TreeView.dragAndDropController !== undefined) {
				try {
					TreeView.dragAndDropController = undefined;
				} catch {
					/* view already disposed */
				}
			}
		} catch {
			/* swallow */
		}
	};

	document.addEventListener("cel:tree-view:create", OnCreate);

	document.addEventListener("cel:tree-view:dispose", OnDispose);

	return () => {
		PendingOptions.Dispose();

		document.removeEventListener("cel:tree-view:create", OnCreate);

		document.removeEventListener("cel:tree-view:dispose", OnDispose);
	};
};
export default InstallTreeViewDOM;
