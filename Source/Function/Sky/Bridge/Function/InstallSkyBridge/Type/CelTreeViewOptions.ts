/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/CelTreeViewOptions.ts: options Cocoon sends with `$registerTreeViewDataProvider`, forwarded on `sky://tree-view/create`.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/CelTreeViewOptions
 */

/** Options Cocoon sends with `$registerTreeViewDataProvider`, forwarded on `sky://tree-view/create`. */
export default interface CelTreeViewOptions {
	/** Mime types the extension accepts on drop. */
	dropMimeTypes?: unknown;

	/** Mime types the extension provides on drag. */
	dragMimeTypes?: unknown;

	/** Whether the extension provides `handleDrag`. */
	hasHandleDrag?: unknown;

	/** Whether the extension provides `handleDrop`. */
	hasHandleDrop?: unknown;

	/** Toolbar collapse-all flag. */
	showCollapseAll?: unknown;

	/** Multi-select flag. */
	canSelectMany?: unknown;

	/** Extension-managed checkbox flag. */
	manuallyManageCheckboxes?: unknown;
}
