/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/DefinitionProvider.ts: wildcard definition provider forwarding `language:provideDefinition`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/DefinitionProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import Position0 from "../Function/Normalize/Position0.js";
import ReviveUris from "../Function/Normalize/ReviveUris.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard definition provider forwarding `language:provideDefinition`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideDefinition: async (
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

					"language:provideDefinition",

					{ position: Position0(Position), uri: URI },

					Token,
				),
			) ?? null
		);
	},
});
