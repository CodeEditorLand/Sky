/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/LinkedEditingRangeProvider.ts: wildcard linked-editing-range provider forwarding `language:provideLinkedEditingRanges`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/LinkedEditingRangeProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ArrayOf from "../Function/Normalize/ArrayOf.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import Position0 from "../Function/Normalize/Position0.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard linked-editing-range provider forwarding `language:provideLinkedEditingRanges`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideLinkedEditingRanges: async (
		Model: any,

		Position: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return null;

		const Response = await InvokeFeature(
			Runtime,

			"language:provideLinkedEditingRanges",

			{ position: Position0(Position), uri: URI },

			Token,
		);

		if (!Response) return null;

		let WordPattern: RegExp | undefined;

		const Pattern = Response.wordPattern;

		if (Pattern && typeof Pattern.pattern === "string") {
			try {
				WordPattern = new RegExp(
					Pattern.pattern,

					Pattern.flags ?? "",
				);
			} catch {
				/* malformed pattern - leave undefined */
			}
		}

		return {
			ranges: ArrayOf(Response, "ranges"),

			wordPattern: WordPattern,
		};
	},
});
