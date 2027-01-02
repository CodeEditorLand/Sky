/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/DocumentFormattingEditProvider.ts: wildcard document-formatting provider forwarding `language:provideDocumentFormattingEdits`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/DocumentFormattingEditProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ArrayOf from "../Function/Normalize/ArrayOf.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import OptionsOf from "../Function/Normalize/OptionsOf.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard document-formatting provider forwarding `language:provideDocumentFormattingEdits`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideDocumentFormattingEdits: async (
		Model: any,

		Options: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return [];

		return ArrayOf(
			await InvokeFeature(
				Runtime,

				"language:provideDocumentFormattingEdits",

				{ options: OptionsOf(Options), uri: URI },

				Token,
			),
		);
	},
});
