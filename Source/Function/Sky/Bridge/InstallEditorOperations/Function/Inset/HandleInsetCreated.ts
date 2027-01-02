/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Inset/HandleInsetCreated.ts: handles `sky://editor/inset-created`.
 *
 * @module Bridge/InstallEditorOperations/Function/Inset/HandleInsetCreated
 */

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";
import DispatchEditorDOM from "../Bridge/DispatchEditorDOM.js";
import PaintInset from "./PaintInset.js";

/** Handles `sky://editor/inset-created`. */
export default (Runtime: EditorOperationsRuntime, Payload: any): void => {
	const Handle = String(Payload?.handle ?? "");

	if (!Handle) return;

	const Record = {
		editorId: String(Payload?.editorId ?? ""),

		extensionId: Payload?.extensionId,

		extensionLocation: Payload?.extensionLocation,

		handle: Handle,

		height: Payload?.height,

		html: Payload?.html ?? "",

		line: Payload?.line,

		messages: [],

		options: Payload?.options,

		uri: Payload?.uri,
	};

	Runtime.InsetRecords.set(Handle, Record);

	PaintInset(Runtime, Record);

	DispatchEditorDOM("cel:editor:inset-created", Payload);
};
