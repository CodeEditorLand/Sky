/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/CelTreeView.ts: subset of `ITreeView` the bridge reads and writes.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/CelTreeView
 */

// `ITreeView` from `vs/workbench/common/views`. Only the shape Sky
// actually writes to (`dataProvider`) is typed - the rest is optional
// read-only metadata the stock pane handles.
/** The subset of `ITreeView` the bridge reads and writes. */
export default interface CelTreeView {
	/** Data provider the bridge attaches to answer `getChildren`. */
	dataProvider:
		| undefined
		| {
				getChildren(element?: {
					handle?: string;
				}): Promise<unknown[] | undefined>;

				isTreeEmpty?: boolean;
		  };

	/** View title. */
	title?: string;

	/** View description. */
	description?: string | undefined;

	/** Empty-state message. */
	message?: string | undefined;

	/** Show the collapse-all action in the view toolbar. */
	showCollapseAllAction?: boolean;

	/** Allow selecting multiple tree items. */
	canSelectMany?: boolean;

	/** Whether the extension manages checkbox state itself. */
	manuallyManageCheckboxes?: boolean;

	/** Workbench drag/drop controller attached by the bridge. */
	dragAndDropController?: unknown;

	/** Re-render the view. */
	refresh?(
		treeItems?: readonly unknown[],

		checkboxesChanged?: readonly unknown[],
	): Promise<void>;
}
