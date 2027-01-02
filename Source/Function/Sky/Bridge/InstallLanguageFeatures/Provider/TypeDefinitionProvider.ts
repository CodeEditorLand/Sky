/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/TypeDefinitionProvider.ts: wildcard type-definition provider forwarding `language:provideTypeDefinition`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/TypeDefinitionProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import Position0 from "../Function/Normalize/Position0.js";
import ReviveUris from "../Function/Normalize/ReviveUris.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard type-definition provider forwarding `language:provideTypeDefinition`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideTypeDefinition: async (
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

					"language:provideTypeDefinition",

					{ position: Position0(Position), uri: URI },

					Token,
				),
			) ?? null
		);
	},
});
