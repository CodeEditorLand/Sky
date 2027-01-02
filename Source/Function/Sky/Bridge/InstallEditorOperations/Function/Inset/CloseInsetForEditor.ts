/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Inset/CloseInsetForEditor.ts: notifies the ext host when the editor hosting an inset is closed.
 *
 * @module Bridge/InstallEditorOperations/Function/Inset/CloseInsetForEditor
 */

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

import DispatchEditorDOM from "../Bridge/DispatchEditorDOM.js";
import NotifyCocoon from "../Bridge/NotifyCocoon.js";

import DisposeInsetPaint from "./DisposeInsetPaint.js";

/** Notifies the ext host when the editor hosting an inset is closed. */
export default (Runtime: EditorOperationsRuntime, Closed: any): void => {
	const Editor = Closed?.editor ?? Closed;

	const EditorID = String(Editor?.getId?.() ?? Editor?.id ?? "").split(
		",",
	)[0];

	const URI = String(
		Editor?.resource?.toString?.() ??
			Editor?.editorInput?.resource?.toString?.() ??
			Closed?.resource?.toString?.() ??
			"",
	);

	for (const [Handle, Record] of Runtime.InsetRecords) {
		const RecordID = String(Record?.editorId ?? "").split(",")[0];

		const RecordURI = String(
			Record?.uri?.toString?.() ??
				Record?.uri?.external ??
				Record?.uri?.path ??
				Record?.uri ??
				"",
		);

		const Matches =
			(EditorID && RecordID && EditorID === RecordID) ||
			(URI && RecordURI && URI === RecordURI);

		if (!Matches) continue;

		DisposeInsetPaint(Record);

		Runtime.InsetRecords.delete(Handle);

		NotifyCocoon(Runtime, "ExtHostEditorInsets$onDidDispose", {
			handle: Handle,
			shape: "ExtHostEditorInsets",
		});

		DispatchEditorDOM("cel:editor:inset-disposed", {
			handle: Handle,
		});
	}
};
