/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/ColorProvider.ts: wildcard color provider forwarding color presentations and document colors.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/ColorProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ArrayOf from "../Function/Normalize/ArrayOf.js";
import ColorTupleOf from "../Function/Normalize/ColorTupleOf.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import NormalizeColor from "../Function/Normalize/NormalizeColor.js";
import RangeOf from "../Function/Normalize/RangeOf.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard color provider forwarding color presentations and document colors. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideColorPresentations: async (
		Color: any,

		Context: any,

		Token: any,
	) => {
		const URI = ModelURI(Context?.document);

		if (!URI) return [];

		const Range = RangeOf(Context?.range);

		if (!Range) return [];

		return ArrayOf(
			await InvokeFeature(
				Runtime,

				"language:provideColorPresentations",

				{
					colorInfo: {
						color: ColorTupleOf(Color),

						range: Range,
					},

					uri: URI,
				},

				Token,
			),
		);
	},

	provideDocumentColors: async (Model: any, Token: any) => {
		const URI = ModelURI(Model);

		if (!URI) return [];

		return ArrayOf(
			await InvokeFeature(
				Runtime,

				"language:provideDocumentColors",

				{ uri: URI },

				Token,
			),
		).map((Entry: any) => ({
			color: NormalizeColor(Entry?.color),

			range: Entry?.range,
		}));
	},
});
