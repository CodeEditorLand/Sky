/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/CodeLensProvider.ts: wildcard code-lens provider with two-phase resolve.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/CodeLensProvider
 */

import { SkyLanguageFeaturesAdapter } from "../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";
import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ReleaseItem from "../Function/Invoke/ReleaseItem.js";
import ResolveItem from "../Function/Invoke/ResolveItem.js";
import ArrayOf from "../Function/Normalize/ArrayOf.js";
import MergeDefined from "../Function/Normalize/MergeDefined.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import WithHandle from "../Function/Normalize/WithHandle.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard code-lens provider with two-phase resolve. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideCodeLenses: async (Model: any, Token: any) => {
		const URI = ModelURI(Model);

		if (!URI) return undefined;

		const Response = await InvokeFeature(
			Runtime,

			"language:provideCodeLenses",

			{ uri: URI },

			Token,
		);

		const Lenses = ArrayOf(Response, "lenses");

		if (!Response) return undefined;

		const ProviderHandle =
			SkyLanguageFeaturesAdapter.DecodeProviderHandle(Response) ??
			SkyLanguageFeaturesAdapter.DecodeProviderHandle(Lenses[0]);

		return {
			dispose: () => {
				ReleaseItem(
					Runtime,

					"language:releaseCodeLenses",

					ProviderHandle,

					Response.cacheId,
				);
			},

			lenses: Lenses.map((Lens: any) => WithHandle(Lens, ProviderHandle)),
		};
	},

	resolveCodeLens: async (
		_Model: any,

		CodeLens: any,

		Token: any,
	) => {
		const Handle =
			SkyLanguageFeaturesAdapter.DecodeProviderHandle(CodeLens);

		if (Handle === undefined) return CodeLens;

		const Response = await ResolveItem(
			Runtime,

			"language:resolveCodeLens",

			Handle,

			"symbol",

			CodeLens,

			Token,
		);

		if (!Response) return CodeLens;

		return MergeDefined(CodeLens, Response);
	},
});
