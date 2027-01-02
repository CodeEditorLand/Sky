/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/DetachNotebookModel.ts: disposes one bound model's listener when the workbench removes it
 *
 * @module Bridge/InstallNotebooks/Function/Model/DetachNotebookModel
 */

import NotebooksBridgeState from "../../Value/NotebooksBridgeState.js";

/** Disposes one bound model's listener when the workbench removes it. */
const DetachNotebookModel = (Model: any): void => {
	try {
		const Binding = NotebooksBridgeState.BoundNotebookModels.get(Model);

		if (!Binding) return;

		Binding.dispose();

		NotebooksBridgeState.BoundNotebookModels.delete(Model);

		if (Binding.key && NotebooksBridgeState.NotebookModelBindings.get(Binding.key) === Binding) {
			NotebooksBridgeState.NotebookModelBindings.delete(Binding.key);
		}
	} catch {
		/* best-effort detach */
	}
};

export default DetachNotebookModel;

