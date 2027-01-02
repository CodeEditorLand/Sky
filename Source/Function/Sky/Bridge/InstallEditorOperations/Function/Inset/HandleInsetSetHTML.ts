/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Inset/HandleInsetSetHTML.ts: handles `sky://editor/inset-set-html`.
 *
 * @module Bridge/InstallEditorOperations/Function/Inset/HandleInsetSetHTML
 */

import DispatchEditorDOM from "../Bridge/DispatchEditorDOM.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

/** Handles `sky://editor/inset-set-html`. */
export default (Runtime: EditorOperationsRuntime, Payload: any): void => {
	const Handle = String(Payload?.handle ?? "");

	const Record = Runtime.InsetRecords.get(Handle);

	if (Record) {
		Record.html = Payload?.html ?? "";

		try {
			Record.webview?.setHtml?.(String(Record.html));
		} catch {
			/* webview may be unavailable or disposed */
		}
	}

	DispatchEditorDOM("cel:editor:inset-set-html", Payload);
};
