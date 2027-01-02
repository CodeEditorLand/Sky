/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/DocumentRangeFormattingEditProvider.ts: wildcard range-formatting provider with the per-range fallback.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/DocumentRangeFormattingEditProvider
 */

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ArrayOf from "../Function/Normalize/ArrayOf.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import OptionsOf from "../Function/Normalize/OptionsOf.js";
import RangeOf from "../Function/Normalize/RangeOf.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard range-formatting provider with the per-range fallback. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideDocumentRangeFormattingEdits: async (
		Model: any,

		Range: any,

		Options: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return [];

		return ArrayOf(
			await InvokeFeature(
				Runtime,

				"language:provideDocumentRangeFormattingEdits",

				{
					options: OptionsOf(Options),

					range: RangeOf(Range),

					uri: URI,
				},

				Token,
			),
		);
	},

	provideDocumentRangesFormattingEdits: async (
		Model: any,

		Ranges: any,

		Options: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return [];

		const OptionsPayload = OptionsOf(Options);

		const RangeList = (Ranges ?? []).map(RangeOf);

		const Response = await InvokeFeature(
			Runtime,

			"language:provideDocumentRangesFormattingEdits",

			{
				options: OptionsPayload,

				ranges: RangeList,

				uri: URI,
			},

			Token,
		);

		if (Response !== null && Response !== undefined) {
			return ArrayOf(Response);
		}

		// Mountain answers null when the extension's range provider
		// has no `provideDocumentRangesFormattingEdits`; fall back
		// to the single-range channel so range formatting still
		// works for those extensions.
		const Edits: any[] = [];

		for (const Range of RangeList) {
			const Single = await InvokeFeature(
				Runtime,

				"language:provideDocumentRangeFormattingEdits",

				{
					options: OptionsPayload,

					range: Range,

					uri: URI,
				},

				Token,
			);

			if ((Token as any)?.isCancellationRequested) {
				return [];
			}

			Edits.push(...ArrayOf(Single));
		}

		return Edits;
	},
});
