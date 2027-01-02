/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Handler/HandleNotebookClosed.ts: handles `sky://notebook/closed` by relaying the DOM mirror and forgetting the opened notebook
 *
 * @module Bridge/InstallNotebooks/Function/Handler/HandleNotebookClosed
 */

import { Relay } from "../../../Relay.js";

import NotebooksBridgeState from "../../Value/NotebooksBridgeState.js";

import URIText from "../URI/URIText.js";

/** Handles `sky://notebook/closed`: relay and drop the opened-notebook entry. */
const HandleNotebookClosed = (Payload: any): void => {
	Relay("cel:notebook:closed", Payload);

	try {
		NotebooksBridgeState.OpenedNotebooks.delete(
			URIText(Payload?.uri ?? Payload),
		);
	} catch {
		/* swallow */
	}
};

export default HandleNotebookClosed;

