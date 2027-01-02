/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Editor/HandleEditorSaveAll.ts: handles `sky://editor/saveAll` by running `workbench.action.files.saveAll`.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Editor/HandleEditorSaveAll
 */

import { SkyEditorAndOutputAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/EditorAndOutput.js";

import { ShouldYieldToStockRenderer } from "../../../StockEffect.js";

import type EditorAndOutputRuntime from "../../Type/EditorAndOutputRuntime.js";

import SwallowCatch from "../SwallowCatch.js";

/** Handles one `sky://editor/saveAll` payload. */
export default (
	Runtime: EditorAndOutputRuntime,

	RawPayload: any,
): void => {
	const { GetWorkbench } = Runtime.Dependencies;

	if (
		ShouldYieldToStockRenderer(
			RawPayload,

			SkyEditorAndOutputAdapter.EffectPolicy,

			SkyEditorAndOutputAdapter.NativeExtensionHostOwns(),
		)
	) {
		return;
	}

	const Wb = GetWorkbench();

	if (!Wb) return;

	SwallowCatch(
		Wb.commands.executeCommand("workbench.action.files.saveAll"),
	);
};
