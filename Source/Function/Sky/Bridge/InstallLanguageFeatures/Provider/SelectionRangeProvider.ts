/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/SelectionRangeProvider.ts: wildcard selection-range provider forwarding `language:provideSelectionRanges`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/SelectionRangeProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ArrayOf from "../Function/Normalize/ArrayOf.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import Position0 from "../Function/Normalize/Position0.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard selection-range provider forwarding `language:provideSelectionRanges`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideSelectionRanges: async (
		Model: any,

		Positions: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return [];

		return ArrayOf(
			await InvokeFeature(
				Runtime,

				"language:provideSelectionRanges",

				{
					positions: (Positions ?? []).map(Position0),

					uri: URI,
				},

				Token,
			),
		);
	},
});
