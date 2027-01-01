/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/DocumentDropEditProvider.ts: wildcard document-drop-edit provider forwarding `language:provideDocumentOnDropEdits`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/DocumentDropEditProvider
 */

import { SkyLanguageFeaturesAdapter } from "../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";

import DataTransferDTOFrom from "../Function/Transfer/DataTransferDTOFrom.js";

import DropOrPasteEditsOf from "../Function/Transfer/DropOrPasteEditsOf.js";

import MergeDefined from "../Function/Normalize/MergeDefined.js";

import ModelURI from "../Function/Normalize/ModelURI.js";

import Position0 from "../Function/Normalize/Position0.js";

import ReviveUris from "../Function/Normalize/ReviveUris.js";

import WithHandle from "../Function/Normalize/WithHandle.js";

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";

import ReleaseItem from "../Function/Invoke/ReleaseItem.js";

import ResolveItem from "../Function/Invoke/ResolveItem.js";

import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard document-drop-edit provider forwarding `language:provideDocumentOnDropEdits`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	dropMimeTypes: ["*/*"],

	provideDocumentDropEdits: async (
		Model: any,

		Position: any,

		DataTransfer: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return undefined;

		const Response = await InvokeFeature(Runtime,
			"language:provideDocumentOnDropEdits",

			{
				dataTransfer:
					await DataTransferDTOFrom(DataTransfer),

				position: Position0(Position),

				uri: URI,
			},

			Token,
		);

		if (!Response) return undefined;

		const Edits = DropOrPasteEditsOf(Runtime, Response, false);

		const ProviderHandle = SkyLanguageFeaturesAdapter.DecodeProviderHandle(Edits[0]);

		return {
			dispose: () => {
				ReleaseItem(Runtime,
					"language:releaseDocumentOnDropEdits",

					ProviderHandle,

					Edits[0]?._cacheId?.[0],
				);
			},

			edits: Edits.map((Edit: any) =>
				WithHandle(Edit, ProviderHandle),
			),
		};
	},

	providedDropEditKinds: [],

	resolveDocumentDropEdit: async (Edit: any, Token: any) => {
		const Handle = SkyLanguageFeaturesAdapter.DecodeProviderHandle(Edit);

		const ID = Edit?._cacheId;

		if (Handle === undefined || ID === undefined) return Edit;

		const Response = await ResolveItem(Runtime,
			"language:resolveDropEdit",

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
		});
	},
});
