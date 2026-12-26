/**
 * # Sky/Source/Function/Sky/Bridge/InstallTreeView/Interface/CelTreeViewDescriptor.ts: minimal tree-view descriptor surface.
 *
 * @module Bridge/InstallTreeView/Interface/CelTreeViewDescriptor
 */

/** Minimal tree-view descriptor surface resolved from the workbench services. */
export default interface CelTreeViewDescriptor {

	/** Data provider attached to the tree view; the workbench renders only when set. */
	dataProvider:
		| undefined
		| {
				getChildren(element?: {
					handle?: string;
				}): Promise<unknown[] | undefined>;

				isTreeEmpty?: boolean;
		  };

	/** Optional view title. */
	title?: string;

	/** Optional view description. */
	description?: string | undefined;

	/** Optional empty-state message. */
	message?: unknown;

	/** Optional view badge. */
	badge?: { value: number; tooltip?: string } | undefined;

	/** Workbench tree root; its `children` hold the loaded root items. */
	root?: { children?: unknown[] };

	/** Underlying Monaco tree widget, used to collapse an item. */
	tree?: {
		collapse?(item: unknown, recursive?: boolean): unknown;
	};

	/** Expands one or more loaded items. */
	expand?(items: unknown | unknown[]): Promise<unknown> | unknown;

	/** Scrolls the tree to a loaded item. */
	reveal?(item: unknown): Promise<unknown> | unknown;

	/** Selects loaded items. */
	setSelection?(items: unknown[]): void;

	/** Focuses a loaded item. */
	setFocus?(item?: unknown): void;

	/** Returns the current selection. */
	getSelection?(): unknown[];

	/** Drag/drop controller attached by the extension registration. */
	dragAndDropController?: unknown;

	/** Requests a refresh of the tree data. */
	refresh?(
		treeItems?: readonly unknown[],

		checkboxesChanged?: readonly unknown[],
	): Promise<void>;

	/** Whether the provider implements `resolveTreeItem` (`tree:hasResolve`). */
	hasResolve?: boolean;
}
