/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Workspace/HandleWorkspaceSaveAs.ts: handles `sky://workspace/saveAs`: saves the requested source URI through ITextFileService.saveAs and resolves the target URI.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Workspace/HandleWorkspaceSaveAs
 */

import { SkyEditorAndOutputAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/EditorAndOutput.js";

import { ShouldYieldToStockRenderer } from "../../../StockEffect.js";

import type EditorAndOutputRuntime from "../../Type/EditorAndOutputRuntime.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import ExtractSaveURIArg from "./ExtractSaveURIArg.js";
import ResolveSaveResource from "./ResolveSaveResource.js";

/** Handles one `sky://workspace/saveAs` round-trip payload. */
export default async (
	Runtime: EditorAndOutputRuntime,

	RawPayload: any,
): Promise<void> => {
	const { GetWorkbench, ResolveUIRequest } = Runtime.Dependencies;

	const RequestIdentifier =
		typeof RawPayload?.RequestIdentifier === "string"
			? RawPayload.RequestIdentifier
			: undefined;

	const Payload = RawPayload?.Payload ?? RawPayload;

	if (
		ShouldYieldToStockRenderer(
			RawPayload,

			SkyEditorAndOutputAdapter.EffectPolicy,

			SkyEditorAndOutputAdapter.NativeExtensionHostOwns(),
		)
	) {
		return;
	}

	const URIArg = ExtractSaveURIArg(Payload);

	let Resolved: unknown = URIArg ?? null;

	try {
		const Services: any = ReadCelService();

		const TextFileService =
			ReadCelService<any>(CelServiceKey.TextFileService, Services) ??
			ReadCelService<any>(CelServiceKey.textFileService, Services) ??
			ReadCelService<any>(CelServiceKey.TextFile, Services);

		const Resource = ResolveSaveResource(
			URIArg,

			ReadCelService<any>(CelServiceKey.URI, Services) ??
				(globalThis as any).__cel_URI,
		);

		if (
			Resource !== undefined &&
			typeof TextFileService?.saveAs === "function"
		) {
			// TargetResolved -> Saved: pass the source resource; the
			// service returns the target URI, or `undefined` when the
			// save dialog is cancelled.
			const Saved = await TextFileService.saveAs(Resource);

			if (Saved !== undefined && Saved !== null) {
				Resolved =
					typeof Saved?.toString === "function"
						? Saved.toString()
						: String(Saved);
			}
		} else if (!URIArg) {
			const Wb = GetWorkbench();

			if (Wb) {
				await Wb.commands.executeCommand(
					"workbench.action.files.saveAs",
				);
			}
		}
	} catch {
		/* best-effort */
	}

	if (RequestIdentifier) {
		void ResolveUIRequest(RequestIdentifier, Resolved);
	}
};
