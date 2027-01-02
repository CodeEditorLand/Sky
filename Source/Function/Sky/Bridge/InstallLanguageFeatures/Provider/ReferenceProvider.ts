/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/ReferenceProvider.ts: wildcard reference provider forwarding `language:provideReferences`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/ReferenceProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import Position0 from "../Function/Normalize/Position0.js";
import ReviveUris from "../Function/Normalize/ReviveUris.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard reference provider forwarding `language:provideReferences`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideReferences: async (
		Model: any,

		Position: any,

		Context: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return null;

		return (
			ReviveUris(
				Runtime,

				await InvokeFeature(
					Runtime,

					"language:provideReferences",

					{
						context: {
							includeDeclaration:
								Context?.includeDeclaration !== false,
						},

						position: Position0(Position),

						uri: URI,
					},

					Token,
				),
			) ?? null
		);
	},
});
