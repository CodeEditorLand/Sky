/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Type/NotebooksBridgeState.ts: module-level mutable notebook bridge state shared by the decomposed leaves
 *
 * @module Bridge/InstallNotebooks/Type/NotebooksBridgeState
 */

import type NotebookModelBinding from "./NotebookModelBinding.js";

/** Module-level mutable notebook bridge state shared by the decomposed leaves. */
export default interface NotebooksBridgeState {
	/** Workbench notebook editors that already have property listeners attached. */
	BoundEditors: WeakSet<object>;

	/** Notebooks announced through `sky://notebook/opened`, keyed by URI text. */
	OpenedNotebooks: Map<string, { uri: unknown; viewType: string }>;

	/** Bound models by instance and by URI text. */
	BoundNotebookModels: WeakMap<object, NotebookModelBinding>;

	NotebookModelBindings: Map<string, NotebookModelBinding>;

	/** One-shot service hooks (model add/remove, dirty/save, services-ready). */
	NotebookModelEventsHooked: boolean;

	NotebookModelResolverHooked: boolean;

	NotebookModelServicesReadyHooked: boolean;

	NotebookModelOpenedHooked: boolean;
}

