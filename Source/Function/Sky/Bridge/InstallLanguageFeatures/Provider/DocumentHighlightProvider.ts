/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/DocumentHighlightProvider.ts: wildcard document-highlight provider forwarding `language:provideDocumentHighlights`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/DocumentHighlightProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ArrayOf from "../Function/Normalize/ArrayOf.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import Position0 from "../Function/Normalize/Position0.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard document-highlight provider forwarding `language:provideDocumentHighlights`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideDocumentHighlights: async (
		Model: any,

		Position: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return [];

		return ArrayOf(
			await InvokeFeature(
				Runtime,

				"language:provideDocumentHighlights",

				{ position: Position0(Position), uri: URI },

				Token,
			),
		);
	},
});
