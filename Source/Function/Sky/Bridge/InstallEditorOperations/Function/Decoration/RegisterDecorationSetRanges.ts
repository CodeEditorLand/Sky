/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Decoration/RegisterDecorationSetRanges.ts: registers the `sky://decorations/set-ranges` editor decoration handler.
 *
 * @module Bridge/InstallEditorOperations/Function/Decoration/RegisterDecorationSetRanges
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

import HandleDecorationSetRanges from "./HandleDecorationSetRanges.js";

/** Registers the `sky://decorations/set-ranges` editor decoration handler. */
export default async (Runtime: EditorOperationsRuntime): Promise<void> => {
	const { Register } = Runtime.Dependencies;

	await Register(SkyEvent.DecorationSetRanges, (Payload: any) =>
		HandleDecorationSetRanges(Runtime, Payload),
	);
};
