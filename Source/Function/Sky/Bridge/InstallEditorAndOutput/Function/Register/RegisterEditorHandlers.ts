/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Register/RegisterEditorHandlers.ts: registers the window, editor and workspace channel handlers in the installer order.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Register/RegisterEditorHandlers
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type EditorAndOutputRuntime from "../../Type/EditorAndOutputRuntime.js";

import HandleEditorApplyEdits from "../Editor/HandleEditorApplyEdits.js";
import HandleEditorDiff from "../Editor/HandleEditorDiff.js";
import HandleEditorSaveAll from "../Editor/HandleEditorSaveAll.js";
import HandleEditorOpenDocument from "../OpenDocument/HandleEditorOpenDocument.js";
import HandleWindowCloseRequested from "../Window/HandleWindowCloseRequested.js";
import HandleWindowShowTextDocument from "../Window/HandleWindowShowTextDocument.js";
import HandleWorkSpaceApplyEdit from "../Workspace/HandleWorkSpaceApplyEdit.js";
import HandleWorkspaceSave from "../Workspace/HandleWorkspaceSave.js";
import HandleWorkspaceSaveAll from "../Workspace/HandleWorkspaceSaveAll.js";
import HandleWorkspaceSaveAs from "../Workspace/HandleWorkspaceSaveAs.js";

/** Registers the window, editor and workspace channel handlers. */
export default async (Runtime: EditorAndOutputRuntime): Promise<void> => {
	const Register = Runtime.Dependencies.Register;

	await Register(SkyEvent.WindowCloseRequested, () =>
		HandleWindowCloseRequested(Runtime),
	);

	await Register(SkyEvent.EditorOpenDocument, (Payload: any) =>
		HandleEditorOpenDocument(Runtime, Payload),
	);

	await Register(SkyEvent.EditorSaveAll, (Payload: any) =>
		HandleEditorSaveAll(Runtime, Payload),
	);

	await Register(SkyEvent.WorkspaceSave, (Payload: any) =>
		HandleWorkspaceSave(Runtime, Payload),
	);

	await Register(SkyEvent.WorkspaceSaveAll, (Payload: any) =>
		HandleWorkspaceSaveAll(Runtime, Payload),
	);

	await Register(SkyEvent.WorkspaceSaveAs, (Payload: any) =>
		HandleWorkspaceSaveAs(Runtime, Payload),
	);

	await Register(SkyEvent.WorkSpaceApplyEdit, (Payload: any) =>
		HandleWorkSpaceApplyEdit(Runtime, Payload),
	);

	await Register(SkyEvent.WindowShowTextDocument, (Payload: any) =>
		HandleWindowShowTextDocument(Runtime, Payload),
	);

	await Register(SkyEvent.EditorDiff, (Payload: any) =>
		HandleEditorDiff(Runtime, Payload),
	);

	await Register(SkyEvent.EditorApplyEdits, HandleEditorApplyEdits);
};
