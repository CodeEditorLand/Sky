/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Inset/HandleInsetSetOptions.ts: handles `sky://editor/inset-set-options`.
 *
 * @module Bridge/InstallEditorOperations/Function/Inset/HandleInsetSetOptions
 */

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";
import DispatchEditorDOM from "../Bridge/DispatchEditorDOM.js";
import ReviveInsetContentOptions from "./ReviveInsetContentOptions.js";

/** Handles `sky://editor/inset-set-options`. */
export default (Runtime: EditorOperationsRuntime, Payload: any): void => {
	const Handle = String(Payload?.handle ?? "");

	const Record = Runtime.InsetRecords.get(Handle);

	if (Record) {
		Record.options = Payload?.options;

		try {
			if (Record.webview) {
				Record.webview.contentOptions = ReviveInsetContentOptions(
					Runtime,

					Record.options,
				);
			}
		} catch {
			/* webview may be unavailable or disposed */
		}
	}

	DispatchEditorDOM("cel:editor:inset-set-options", Payload);
};
