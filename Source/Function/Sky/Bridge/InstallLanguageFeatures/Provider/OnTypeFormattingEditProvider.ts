/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/OnTypeFormattingEditProvider.ts: wildcard on-type formatting provider forwarding `language:provideOnTypeFormattingEdits`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/OnTypeFormattingEditProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ArrayOf from "../Function/Normalize/ArrayOf.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import OptionsOf from "../Function/Normalize/OptionsOf.js";
import Position0 from "../Function/Normalize/Position0.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard on-type formatting provider forwarding `language:provideOnTypeFormattingEdits`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	autoFormatTriggerCharacters: [";", "\n", "}", ")", "]"],

	provideOnTypeFormattingEdits: async (
		Model: any,

		Position: any,

		Character: any,

		Options: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return [];

		return ArrayOf(
			await InvokeFeature(
				Runtime,

				"language:provideOnTypeFormattingEdits",

				{
					character: Character,

					options: OptionsOf(Options),

					position: Position0(Position),

					uri: URI,
				},

				Token,
			),
		);
	},
});
