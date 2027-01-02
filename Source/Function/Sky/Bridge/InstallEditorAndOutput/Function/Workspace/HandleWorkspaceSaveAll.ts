/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Workspace/HandleWorkspaceSaveAll.ts: handles `sky://workspace/saveAll`: saves all dirty documents and resolves true.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Workspace/HandleWorkspaceSaveAll
 */

import { SkyEditorAndOutputAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/EditorAndOutput.js";

import { ShouldYieldToStockRenderer } from "../../../StockEffect.js";

import type EditorAndOutputRuntime from "../../Type/EditorAndOutputRuntime.js";

/** Handles one `sky://workspace/saveAll` round-trip payload. */
export default async (
	Runtime: EditorAndOutputRuntime,

	RawPayload: any,
): Promise<void> => {
	const { GetWorkbench, ResolveUIRequest } = Runtime.Dependencies;

	const RequestIdentifier =
		typeof RawPayload?.RequestIdentifier === "string"
			? RawPayload.RequestIdentifier
			: undefined;

	if (
		ShouldYieldToStockRenderer(
			RawPayload,

			SkyEditorAndOutputAdapter.EffectPolicy,

			SkyEditorAndOutputAdapter.NativeExtensionHostOwns(),
		)
	) {
		return;
	}

	try {
		const Wb = GetWorkbench();

		if (Wb) {
			await Wb.commands.executeCommand(
				"workbench.action.files.saveAll",
			);
		}
	} catch {
		/* best-effort */
	}

	if (RequestIdentifier) {
		void ResolveUIRequest(RequestIdentifier, true);
	}
};
