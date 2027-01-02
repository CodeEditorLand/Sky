/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/FoldingRangeProvider.ts: wildcard folding-range provider forwarding `language:provideFoldingRanges`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/FoldingRangeProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ArrayOf from "../Function/Normalize/ArrayOf.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard folding-range provider forwarding `language:provideFoldingRanges`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideFoldingRanges: async (
		Model: any,

		_Context: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return [];

		return ArrayOf(
			await InvokeFeature(
				Runtime,

				"language:provideFoldingRanges",

				{ uri: URI },

				Token,
			),
		);
	},
});
