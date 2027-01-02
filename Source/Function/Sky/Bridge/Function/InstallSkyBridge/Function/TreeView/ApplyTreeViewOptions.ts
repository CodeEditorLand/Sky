/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/TreeView/ApplyTreeViewOptions.ts: applies one create payload's toolbar/selection flags and drag/drop controller to the live tree view.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/TreeView/ApplyTreeViewOptions
 */

import GetServices from "../GetServices.js";

import type CelTreeViewOptions from "../../Type/CelTreeViewOptions.js";

import CreateTreeViewDragAndDropController from "./CreateTreeViewDragAndDropController.js";

/**
 * Applies one create payload's toolbar/selection flags and drag/drop
 * controller to the live tree view. Returns false while the view is absent.
 */
const ApplyTreeViewOptions = (
	ViewID: string,

	Options: CelTreeViewOptions,
): boolean => {
	const TreeView = GetServices()?.TreeViewByViewID?.(ViewID);

	if (!TreeView) return false;

	try {
		if (typeof Options.showCollapseAll === "boolean") {
			TreeView.showCollapseAllAction = Options.showCollapseAll;
		}

		if (typeof Options.canSelectMany === "boolean") {
			TreeView.canSelectMany = Options.canSelectMany;
		}

		if (typeof Options.manuallyManageCheckboxes === "boolean") {
			TreeView.manuallyManageCheckboxes =
				Options.manuallyManageCheckboxes;
		}
	} catch {
		/* view may already be initialized with its defaults */
	}

	if (
		Options.hasHandleDrag === true ||
		Options.hasHandleDrop === true ||
		(Array.isArray(Options.dragMimeTypes) ? Options.dragMimeTypes : [])
			.length > 0 ||
		(Array.isArray(Options.dropMimeTypes) ? Options.dropMimeTypes : [])
			.length > 0
	) {
		try {
			TreeView.dragAndDropController =
				CreateTreeViewDragAndDropController(ViewID, Options);
		} catch {
			/* controller setter may throw on a torn-down view */
		}
	}

	return true;
};
export default ApplyTreeViewOptions;
