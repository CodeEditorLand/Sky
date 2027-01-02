/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/CreateNotebooksBridgeState.ts: creates the module-level mutable notebook bridge state shared by the decomposed leaves
 *
 * @module Bridge/InstallNotebooks/Function/CreateNotebooksBridgeState
 */

import type NotebookModelBinding from "../Type/NotebookModelBinding.js";
import type NotebooksBridgeState from "../Type/NotebooksBridgeState.js";

/** Creates the module-level mutable notebook bridge state shared by the decomposed leaves. */
export default (): NotebooksBridgeState => ({
	BoundEditors: new WeakSet<object>(),

	OpenedNotebooks: new Map<string, { uri: unknown; viewType: string }>(),

	BoundNotebookModels: new WeakMap<object, NotebookModelBinding>(),

	NotebookModelBindings: new Map<string, NotebookModelBinding>(),

	NotebookModelEventsHooked: false,

	NotebookModelResolverHooked: false,

	NotebookModelServicesReadyHooked: false,

	NotebookModelOpenedHooked: false,
});

