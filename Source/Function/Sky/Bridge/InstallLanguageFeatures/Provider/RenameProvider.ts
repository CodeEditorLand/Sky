/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/RenameProvider.ts: wildcard rename provider forwarding `language:provideRenameEdits` and `language:prepareRename`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/RenameProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import Position0 from "../Function/Normalize/Position0.js";
import ReviveUris from "../Function/Normalize/ReviveUris.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard rename provider forwarding `language:provideRenameEdits` and `language:prepareRename`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideRenameEdits: async (
		Model: any,

		Position: any,

		NewName: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return null;

		return (
			ReviveUris(
				Runtime,

				await InvokeFeature(
					Runtime,

					"language:provideRenameEdits",

					{
						newName: NewName,

						position: Position0(Position),

						uri: URI,
					},

					Token,
				),
			) ?? null
		);
	},

	resolveRenameLocation: async (
		Model: any,

		Position: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return null;

		return (
			(await InvokeFeature(
				Runtime,

				"language:prepareRename",

				{ position: Position0(Position), uri: URI },

				Token,
			)) ?? null
		);
	},
});
