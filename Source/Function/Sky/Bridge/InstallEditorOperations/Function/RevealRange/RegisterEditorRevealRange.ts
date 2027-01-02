/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/RevealRange/RegisterEditorRevealRange.ts: registers the `sky://editor/reveal-range` editor range reveal handler.
 *
 * @module Bridge/InstallEditorOperations/Function/RevealRange/RegisterEditorRevealRange
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

import HandleEditorRevealRange from "./HandleEditorRevealRange.js";

export default async (Runtime: EditorOperationsRuntime): Promise<void> => {
	const { Register } = Runtime.Dependencies;

	await Register(SkyEvent.EditorRevealRange, (Payload: any) =>
		HandleEditorRevealRange(Runtime, Payload),
	);
};
