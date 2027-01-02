/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Handler/HandleNotebookOpened.ts: handles `sky://notebook/opened` by relaying the DOM mirror, recording the opened notebook and binding its workbench context
 *
 * @module Bridge/InstallNotebooks/Function/Handler/HandleNotebookOpened
 */

import { Relay } from "../../../Relay.js";

import NotebooksBridgeState from "../../Value/NotebooksBridgeState.js";

import DispatchDOM from "../Bridge/DispatchDOM.js";

import ResolveNotebookContext from "../Editor/ResolveNotebookContext.js";

import URIText from "../URI/URIText.js";

/** Handles `sky://notebook/opened`; binding to the workbench service is best-effort. */
const HandleNotebookOpened = (
	Payload: any,

	NativeExtensionHostOwnsNotebooks: boolean,
): void => {
	Relay("cel:notebook:opened", Payload);

	try {
		const URI = Payload?.uri ?? Payload;

		NotebooksBridgeState.OpenedNotebooks.set(URIText(URI), {
			uri: URI,

			viewType: Payload?.viewType ?? "",
		});

		const Context = ResolveNotebookContext(
			URI,
			NativeExtensionHostOwnsNotebooks,
		);

		DispatchDOM("cel:notebook:bound", {
			editorIDs: Context.editorIDs,

			model: Context.model,

			uri: URI,

			viewType: Payload?.viewType ?? "",
		});
	} catch {
		/* binding to the workbench service is best-effort */
	}
};

export default HandleNotebookOpened;

