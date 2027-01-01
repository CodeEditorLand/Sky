/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/HoverProvider.ts: wildcard hover provider forwarding `language:provideHover` with the hover context.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/HoverProvider
 */

import ArrayOf from "../Function/Normalize/ArrayOf.js";

import ModelURI from "../Function/Normalize/ModelURI.js";

import Position0 from "../Function/Normalize/Position0.js";

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";

import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard hover provider forwarding `language:provideHover` with the hover context. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideHover: async (
		Model: any,

		Position: any,

		Token: any,

		Context: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return null;

		const Response = await InvokeFeature(Runtime,
			"language:provideHover",

			{
				context:
					Context && typeof Context === "object"
						? Context
						: {},
				position: Position0(Position),
				uri: URI,
			},

			Token,
		);

		if (!Response) return null;

		const Contents = ArrayOf(Response, "contents");

		if (Contents.length === 0) return null;

		// Preserve extHost's optional verbosity fields alongside
		// the contents and range.
		return { ...Response, contents: Contents };
	},
});
