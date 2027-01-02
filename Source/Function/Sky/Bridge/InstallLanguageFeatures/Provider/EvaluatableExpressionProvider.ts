/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/EvaluatableExpressionProvider.ts: wildcard evaluatable-expression provider forwarding `language:provideEvaluatableExpression`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/EvaluatableExpressionProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import Position0 from "../Function/Normalize/Position0.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard evaluatable-expression provider forwarding `language:provideEvaluatableExpression`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideEvaluatableExpression: async (
		Model: any,

		Position: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return null;

		return (
			(await InvokeFeature(
				Runtime,

				"language:provideEvaluatableExpression",

				{ position: Position0(Position), uri: URI },

				Token,
			)) ?? null
		);
	},
});
