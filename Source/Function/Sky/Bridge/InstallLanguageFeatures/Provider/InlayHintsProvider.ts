/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/InlayHintsProvider.ts: wildcard inlay-hints provider with two-phase resolve.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/InlayHintsProvider
 */

import { SkyLanguageFeaturesAdapter } from "../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";
import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ReleaseItem from "../Function/Invoke/ReleaseItem.js";
import ResolveItem from "../Function/Invoke/ResolveItem.js";
import ArrayOf from "../Function/Normalize/ArrayOf.js";
import MergeDefined from "../Function/Normalize/MergeDefined.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import RangeOf from "../Function/Normalize/RangeOf.js";
import ReviveUris from "../Function/Normalize/ReviveUris.js";
import WithHandle from "../Function/Normalize/WithHandle.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard inlay-hints provider with two-phase resolve. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideInlayHints: async (
		Model: any,

		Range: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return undefined;

		const Response = await InvokeFeature(
			Runtime,

			"language:provideInlayHints",

			{ range: RangeOf(Range), uri: URI },

			Token,
		);

		if (!Response) return undefined;

		const Hints = ArrayOf(Response, "hints");

		const ProviderHandle =
			SkyLanguageFeaturesAdapter.DecodeProviderHandle(Response) ??
			SkyLanguageFeaturesAdapter.DecodeProviderHandle(Hints[0]);

		return {
			dispose: () => {
				ReleaseItem(
					Runtime,

					"language:releaseInlayHints",

					ProviderHandle,

					Response.cacheId,
				);
			},

			hints: ReviveUris(
				Runtime,

				Hints.map((Hint: any) => WithHandle(Hint, ProviderHandle)),
			),
		};
	},

	resolveInlayHint: async (Hint: any, Token: any) => {
		const Handle = SkyLanguageFeaturesAdapter.DecodeProviderHandle(Hint);

		const ID = Hint?.cacheId;

		if (Handle === undefined || ID === undefined) return Hint;

		const Response = await ResolveItem(
			Runtime,

			"language:resolveInlayHint",

			Handle,

			"id",

			ID,

			Token,
		);

		if (!Response) return Hint;

		return MergeDefined(Hint, {
			label:
				Response.label !== undefined
					? ReviveUris(Runtime, Response.label)
					: Hint.label,

			textEdits:
				Response.textEdits !== undefined
					? Response.textEdits
					: Hint.textEdits,

			tooltip:
				Response.tooltip !== undefined
					? Response.tooltip
					: Hint.tooltip,
		});
	},
});
