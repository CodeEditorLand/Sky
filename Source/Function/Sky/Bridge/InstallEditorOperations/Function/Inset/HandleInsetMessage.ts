/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Inset/HandleInsetMessage.ts: handles `sky://editor/inset-message`.
 *
 * @module Bridge/InstallEditorOperations/Function/Inset/HandleInsetMessage
 */

import DispatchEditorDOM from "../Bridge/DispatchEditorDOM.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

/** Handles `sky://editor/inset-message`. */
export default (Runtime: EditorOperationsRuntime, Payload: any): void => {
	const Handle = String(Payload?.handle ?? "");

	const Record = Runtime.InsetRecords.get(Handle);

	if (Record && Array.isArray(Record.messages)) {
		Record.messages.push(Payload?.message);
	}

	try {
		Record?.webview?.postMessage?.(Payload?.message);
	} catch {
		/* webview may be unavailable or disposed */
	}

	DispatchEditorDOM("cel:editor:inset-message", Payload);
};
