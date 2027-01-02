/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/MultiDocumentHighlightProvider.ts: wildcard multi-document-highlight provider forwarding `language:provideMultiDocumentHighlights`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/MultiDocumentHighlightProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import Position0 from "../Function/Normalize/Position0.js";
import ReviveUris from "../Function/Normalize/ReviveUris.js";
import MultiDocumentHighlightMapOf from "../Function/Transfer/MultiDocumentHighlightMapOf.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard multi-document-highlight provider forwarding `language:provideMultiDocumentHighlights`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideMultiDocumentHighlights: async (
		Model: any,

		Position: any,

		OtherModels: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return undefined;

		const Response = await InvokeFeature(
			Runtime,

			"language:provideMultiDocumentHighlights",

			{
				otherDocuments: (OtherModels ?? [])
					.map(ModelURI)
					.filter((Each: string) => Each.length > 0),

				position: Position0(Position),

				uri: URI,
			},

			Token,
		);

		if (Response === null || Response === undefined) {
			return undefined;
		}

		return MultiDocumentHighlightMapOf(ReviveUris(Runtime, Response));
	},

	selector: { language: "*" },
});
