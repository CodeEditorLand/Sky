/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/InlineValuesProvider.ts: wildcard inline-values provider forwarding `language:provideInlineValues`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/InlineValuesProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ArrayOf from "../Function/Normalize/ArrayOf.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import RangeOf from "../Function/Normalize/RangeOf.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard inline-values provider forwarding `language:provideInlineValues`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideInlineValues: async (
		Model: any,

		ViewPort: any,

		Context: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return [];

		return ArrayOf(
			await InvokeFeature(
				Runtime,

				"language:provideInlineValues",

				{
					context: Context ?? {},

					range: RangeOf(ViewPort),

					uri: URI,
				},

				Token,
			),
		);
	},
});
