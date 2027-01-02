/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Completion/NormalizeCompletions.ts: normalizes a completion reply into a Monaco `CompletionList`.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Completion/NormalizeCompletions
 */

import { SkyLanguageFeaturesAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";
import type LanguageFeatureRuntime from "../../Type/LanguageFeatureRuntime.js";
import ReleaseItem from "../Invoke/ReleaseItem.js";
import InflateCompletionItem from "./InflateCompletionItem.js";

/** Normalize a completion reply into a Monaco `CompletionList`. */
export default (Runtime: LanguageFeatureRuntime, Response: any): any => {
	if (!Response) return { incomplete: false, suggestions: [] };

	if (Array.isArray(Response)) {
		return {
			incomplete: false,

			suggestions: Response.map((Item: any) =>
				InflateCompletionItem(Item, undefined),
			).filter(Boolean),
		};
	}

	const ProviderHandle =
		SkyLanguageFeaturesAdapter.DecodeProviderHandle(Response);

	const RawItems = Array.isArray(Response.suggestions)
		? Response.suggestions
		: Array.isArray(Response.b)
			? Response.b
			: Array.isArray(Response.items)
				? Response.items
				: [];

	const DefaultRange = Response.a ?? Response.defaultRanges ?? Response.range;

	const Incomplete =
		Response.incomplete === true ||
		Response.isIncomplete === true ||
		Response.c === true;

	return {
		dispose:
			ProviderHandle !== undefined && typeof Response.x === "number"
				? () =>
						ReleaseItem(
							Runtime,

							"language:releaseCompletionItems",

							ProviderHandle,

							Response.x,
						)
				: undefined,

		incomplete: Incomplete,

		suggestions: RawItems.map((Item: any) =>
			InflateCompletionItem(Item, DefaultRange, ProviderHandle),
		).filter(Boolean),
	};
};
