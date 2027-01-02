/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/DocumentSymbolProvider.ts: wildcard document-symbol provider with the bounded empty-reply retry.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/DocumentSymbolProvider
 */

import {
	Sleep,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ArrayOf from "../Function/Normalize/ArrayOf.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard document-symbol provider with the bounded empty-reply retry. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideDocumentSymbols: async (Model: any, Token: any) => {
		const URI = ModelURI(Model);

		if (!URI) return [];

		// Quick outline asks once and caches the empty result for the
		// model version. The first `language:provideDocumentSymbols`
		// call right after opening a file can return `null` while the
		// document delta reaches the extension host or while the
		// language extension is still registering its provider (the
		// attempt-14 probe needed 0.8-1.6 s before real symbols came
		// back). Retry with a short bounded backoff instead of
		// collapsing that transient null into an empty outline.
		const Language =
			typeof Model?.getLanguageId === "function"
				? String(Model.getLanguageId())
				: "";

		// A real language extension may still be activating (the
		// TypeScript extension takes several seconds on a cold or
		// loaded machine, and its memento hydration blocks on the
		// extension host event loop). Wait up to ~11.8 s for those
		// languages; plaintext/unknown models keep the short
		// ~3 s budget so an empty outline settles quickly.
		const Extended = Language.length > 0 && Language !== "plaintext";

		const RetryDelays = Extended
			? [0, 400, 600, 800, 1000, 1200, 1500, 1800, 2000, 2500]
			: [0, 200, 400, 600, 800, 1050];

		let Symbols: any[] = [];

		for (const Delay of RetryDelays) {
			if (Delay > 0) {
				await Sleep(SystemClock, Delay);
			}

			if (Token?.isCancellationRequested) return [];

			Symbols = ArrayOf(
				await InvokeFeature(
					Runtime,

					"language:provideDocumentSymbols",

					{ uri: URI },

					Token,
				),

				"symbols",
			);

			if (Symbols.length > 0) return Symbols;
		}

		return Symbols;
	},
});
