/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/ApplyTextEdits/RegisterEditorApplyTextEdits.ts: registers the `sky://editor/apply-text-edits` editor edit handler.
 *
 * @module Bridge/InstallEditorOperations/Function/ApplyTextEdits/RegisterEditorApplyTextEdits
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

import HandleEditorApplyTextEdits from "./HandleEditorApplyTextEdits.js";

export default async (Runtime: EditorOperationsRuntime): Promise<void> => {
	const { Register } = Runtime.Dependencies;

	await Register(SkyEvent.EditorApplyTextEdits, async (Payload: any) =>
		HandleEditorApplyTextEdits(Runtime, Payload),
	);
};
