/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/DeclarationProvider.ts: wildcard declaration provider forwarding `language:provideDeclaration`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/DeclarationProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import Position0 from "../Function/Normalize/Position0.js";
import ReviveUris from "../Function/Normalize/ReviveUris.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard declaration provider forwarding `language:provideDeclaration`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideDeclaration: async (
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

					"language:provideDeclaration",

					{ position: Position0(Position), uri: URI },

					Token,
				),
			) ?? null
		);
	},
});
