/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/ResetNotebooksSession.ts: disposes every bound workbench model listener and clears the notebook bridge state
 *
 * @module Bridge/InstallNotebooks/Function/ResetNotebooksSession
 */

import type NotebookModelBinding from "../Type/NotebookModelBinding.js";

import NotebooksBridgeState from "../Value/NotebooksBridgeState.js";

/**
 * Dispose every bound workbench model listener and clear the mirror so a later
 * bridge session starts from empty notebook state.
 */
const ResetNotebooksSession = (): void => {
	for (const Binding of NotebooksBridgeState.NotebookModelBindings.values()) {
		try {
			Binding.dispose();
		} catch {
			/* swallow - the workbench model listener may already be disposed */
		}
	}

	NotebooksBridgeState.NotebookModelBindings.clear();

	NotebooksBridgeState.BoundEditors = new WeakSet<object>();

	NotebooksBridgeState.BoundNotebookModels =
		new WeakMap<object, NotebookModelBinding>();

	NotebooksBridgeState.OpenedNotebooks.clear();

	NotebooksBridgeState.NotebookModelEventsHooked = false;

	NotebooksBridgeState.NotebookModelResolverHooked = false;

	NotebooksBridgeState.NotebookModelServicesReadyHooked = false;

	NotebooksBridgeState.NotebookModelOpenedHooked = false;
};

export default ResetNotebooksSession;

