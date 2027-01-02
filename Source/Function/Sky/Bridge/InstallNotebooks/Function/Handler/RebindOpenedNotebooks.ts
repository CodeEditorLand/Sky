/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Handler/RebindOpenedNotebooks.ts: re-resolves and re-announces every opened notebook when the workbench services appear
 *
 * @module Bridge/InstallNotebooks/Function/Handler/RebindOpenedNotebooks
 */

import NotebooksBridgeState from "../../Value/NotebooksBridgeState.js";

import DispatchDOM from "../Bridge/DispatchDOM.js";

import ResolveNotebookContext from "../Editor/ResolveNotebookContext.js";

/** Re-dispatches `cel:notebook:bound` for every opened notebook after a late service start. */
const RebindOpenedNotebooks = (
	NativeExtensionHostOwnsNotebooks: boolean,
): void => {
	try {
		for (const Entry of NotebooksBridgeState.OpenedNotebooks.values()) {
			const Context = ResolveNotebookContext(
				Entry.uri,
				NativeExtensionHostOwnsNotebooks,
			);

			DispatchDOM("cel:notebook:bound", {
				editorIDs: Context.editorIDs,

				model: Context.model,

				uri: Entry.uri,

				viewType: Entry.viewType,
			});
		}
	} catch {
		/* swallow - binding is best-effort */
	}
};

export default RebindOpenedNotebooks;

