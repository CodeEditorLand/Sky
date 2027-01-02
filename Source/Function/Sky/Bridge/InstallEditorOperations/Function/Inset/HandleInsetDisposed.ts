/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Inset/HandleInsetDisposed.ts: handles `sky://editor/inset-disposed`.
 *
 * @module Bridge/InstallEditorOperations/Function/Inset/HandleInsetDisposed
 */

import DispatchEditorDOM from "../Bridge/DispatchEditorDOM.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

import DisposeInsetPaint from "./DisposeInsetPaint.js";

/** Handles `sky://editor/inset-disposed`. */
export default (Runtime: EditorOperationsRuntime, Payload: any): void => {
	const Handle = String(Payload?.handle ?? "");

	if (Handle) {
		const Record = Runtime.InsetRecords.get(Handle);

		DisposeInsetPaint(Record);

		Runtime.InsetRecords.delete(Handle);
	}

	DispatchEditorDOM("cel:editor:inset-disposed", Payload);
};
