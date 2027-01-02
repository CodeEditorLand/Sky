/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/NewSymbolNamesProvider.ts: wildcard new-symbol-names provider forwarding `language:provideNewSymbolNames`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/NewSymbolNamesProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ArrayOf from "../Function/Normalize/ArrayOf.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import RangeOf from "../Function/Normalize/RangeOf.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard new-symbol-names provider forwarding `language:provideNewSymbolNames`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideNewSymbolNames: async (
		Model: any,

		Range: any,

		TriggerKind: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return [];

		return ArrayOf(
			await InvokeFeature(
				Runtime,

				"language:provideNewSymbolNames",

				{
					range: RangeOf(Range),

					triggerKind: TriggerKind,

					uri: URI,
				},

				Token,
			),
		);
	},

	supportsAutomaticNewSymbolNamesTriggerKind: false,
});
