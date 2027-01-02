/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Workspace/HandleWorkspaceSave.ts: handles `sky://workspace/save`: saves the requested URI through ITextFileService or writes notebook bytes through IFileService.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Workspace/HandleWorkspaceSave
 */

import DecodeBase64 from "@codeeditorland/common/Target/Function/DecodeBase64.js";

import { SkyEditorAndOutputAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/EditorAndOutput.js";

import { ShouldYieldToStockRenderer } from "../../../StockEffect.js";

import type EditorAndOutputRuntime from "../../Type/EditorAndOutputRuntime.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import ExtractSaveURIArg from "./ExtractSaveURIArg.js";
import ResolveSaveResource from "./ResolveSaveResource.js";

/** Handles one `sky://workspace/save` round-trip payload. */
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

	const NotebookBytes =
		Payload && typeof Payload === "object"
			? (Payload.bytes ?? Payload.notebookBytes)
			: undefined;

	let Resolved: unknown = URIArg ?? null;

	try {
		const Services: any = ReadCelService();

		const FileService =
			ReadCelService<any>(CelServiceKey.File, Services) ??
			Services?.FileService;

		const URI =
			ReadCelService<any>(CelServiceKey.URI, Services) ??
			(globalThis as any).__cel_URI;

		const VSBuffer = ReadCelService<any>(CelServiceKey.VSBuffer, Services);

		const TextFileService =
			ReadCelService<any>(CelServiceKey.TextFileService, Services) ??
			ReadCelService<any>(CelServiceKey.textFileService, Services) ??
			ReadCelService<any>(CelServiceKey.TextFile, Services);

		const Resource = ResolveSaveResource(URIArg, URI);

		if (
			typeof NotebookBytes === "string" &&
			NotebookBytes.length > 0 &&
			URIArg &&
			FileService &&
			typeof FileService.writeFile === "function" &&
			URI &&
			VSBuffer
		) {
			// Notebook save: Mountain already serialized the document
			// through `ExtHostNotebook$notebookToData`; write the real
			// bytes through the workbench file service.
			const Bytes = DecodeBase64(NotebookBytes);

			if (!Bytes) {
				throw new Error("Sky:WorkspaceSave:InvalidBase64");
			}

			await FileService.writeFile(
				Resource ?? URIArg,

				VSBuffer.wrap(Bytes),
			);
		} else if (
			TextFileService &&
			typeof TextFileService.save === "function" &&
			Resource
		) {
			// TargetResolved -> Saved: `save(URI)` matches the model
			// map by scheme/authority/path, so it needs a real URI.
			// `force: true` mirrors upstream `$save(uri, { saveAs:
			// false })`, which saves even a clean model.
			const Saved = await TextFileService.save(Resource, {
				force: true,
			});

			if (Saved !== undefined && Saved !== null) {
				Resolved =
					typeof Saved.toString === "function"
						? Saved.toString()
						: String(Saved);
			}
		} else if (!URIArg) {
			// No URI requested: the active editor is the only target.
			const Wb = GetWorkbench();

			if (Wb) {
				await Wb.commands.executeCommand(
					"workbench.action.files.save",
				);
			}
		}
	} catch {
		// Best-effort; Mountain already wrote to disk in SaveOperations.rs.
	}

	if (RequestIdentifier) {
		void ResolveUIRequest(RequestIdentifier, Resolved);
	}
};
