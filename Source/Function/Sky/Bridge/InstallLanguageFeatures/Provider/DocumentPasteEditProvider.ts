/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/DocumentPasteEditProvider.ts: wildcard document-paste-edit provider for prepare and provide paste edits.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/DocumentPasteEditProvider
 */

import { SkyLanguageFeaturesAdapter } from "../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";

import DataTransferDTOFrom from "../Function/Transfer/DataTransferDTOFrom.js";

import DataTransferFromDTO from "../Function/Transfer/DataTransferFromDTO.js";

import DropOrPasteEditsOf from "../Function/Transfer/DropOrPasteEditsOf.js";

import KindValueOf from "../Function/Normalize/KindValueOf.js";

import MergeDefined from "../Function/Normalize/MergeDefined.js";

import ModelURI from "../Function/Normalize/ModelURI.js";

import RangeOf from "../Function/Normalize/RangeOf.js";

import ReviveUris from "../Function/Normalize/ReviveUris.js";

import WithHandle from "../Function/Normalize/WithHandle.js";

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";

import ReleaseItem from "../Function/Invoke/ReleaseItem.js";

import ResolveItem from "../Function/Invoke/ResolveItem.js";

import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard document-paste-edit provider for prepare and provide paste edits. */
export default (Runtime: LanguageFeatureRuntime) => ({
	copyMimeTypes: ["*/*"],

	pasteMimeTypes: ["*/*"],

	prepareDocumentPaste: async (
		Model: any,

		Ranges: any,

		DataTransfer: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return undefined;

		const Response = await InvokeFeature(Runtime,
			"language:prepareDocumentPaste",

			{
				dataTransfer:
					await DataTransferDTOFrom(DataTransfer),

				ranges: (Ranges ?? []).map(RangeOf),

				uri: URI,
			},

			Token,
		);

		if (!Response) return undefined;

		return DataTransferFromDTO(Response);
	},

	provideDocumentPasteEdits: async (
		Model: any,

		Ranges: any,

		DataTransfer: any,

		Context: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return undefined;

		const Only = KindValueOf(Context?.only);

		const Response = await InvokeFeature(Runtime,
			"language:providePasteEdits",

			{
				context: {
					only: Only.length > 0 ? Only : undefined,

					triggerKind: Context?.triggerKind,
				},

				dataTransfer:
					await DataTransferDTOFrom(DataTransfer),

				ranges: (Ranges ?? []).map(RangeOf),

				uri: URI,
			},

			Token,
		);

		if (!Response) return undefined;

		const Edits = DropOrPasteEditsOf(Runtime, Response, true);

		const ProviderHandle = SkyLanguageFeaturesAdapter.DecodeProviderHandle(Edits[0]);

		return {
			dispose: () => {
				ReleaseItem(Runtime,
					"language:releasePasteEdits",

					ProviderHandle,

					Edits[0]?._cacheId?.[0],
				);
			},

			edits: Edits.map((Edit: any) =>
				WithHandle(Edit, ProviderHandle),
			),
		};
	},

	providedPasteEditKinds: [],

	resolveDocumentPasteEdit: async (Edit: any, Token: any) => {
		const Handle = SkyLanguageFeaturesAdapter.DecodeProviderHandle(Edit);

		const ID = Edit?._cacheId;

		if (Handle === undefined || ID === undefined) return Edit;

		const Response = await ResolveItem(Runtime,
			"language:resolvePasteEdit",

			Handle,

			"id",

			ID,

			Token,
		);

		if (!Response) return Edit;

		return MergeDefined(Edit, {
			additionalEdit:
				Response.additionalEdit !== undefined
					? ReviveUris(Runtime, Response.additionalEdit)
					: Edit.additionalEdit,

			insertText:
				Response.insertText !== undefined
					? Response.insertText
					: Edit.insertText,
		});
	},
});
