/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/ImplementationProvider.ts: wildcard implementation provider forwarding `language:provideImplementation`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/ImplementationProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import Position0 from "../Function/Normalize/Position0.js";
import ReviveUris from "../Function/Normalize/ReviveUris.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard implementation provider forwarding `language:provideImplementation`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideImplementation: async (
		Model: any,

		Position: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return null;

		return (
			ReviveUris(
				Runtime,

				await InvokeFeature(
					Runtime,

					"language:provideImplementation",

					{ position: Position0(Position), uri: URI },

					Token,
				),
			) ?? null
		);
	},
});
