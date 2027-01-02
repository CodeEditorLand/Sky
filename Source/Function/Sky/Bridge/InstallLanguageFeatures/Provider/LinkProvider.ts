/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/LinkProvider.ts: wildcard document-link provider with two-phase resolve.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/LinkProvider
 */

import { SkyLanguageFeaturesAdapter } from "../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";
import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ReleaseItem from "../Function/Invoke/ReleaseItem.js";
import ResolveItem from "../Function/Invoke/ResolveItem.js";
import ArrayOf from "../Function/Normalize/ArrayOf.js";
import MergeDefined from "../Function/Normalize/MergeDefined.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import ReviveUris from "../Function/Normalize/ReviveUris.js";
import WithHandle from "../Function/Normalize/WithHandle.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard document-link provider with two-phase resolve. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideLinks: async (Model: any, Token: any) => {
		const URI = ModelURI(Model);

		if (!URI) return undefined;

		const Response = await InvokeFeature(
			Runtime,

			"language:provideDocumentLinks",

			{ uri: URI },

			Token,
		);

		if (!Response) return undefined;

		const Links = ArrayOf(Response, "links");

		const ProviderHandle =
			SkyLanguageFeaturesAdapter.DecodeProviderHandle(Response) ??
			SkyLanguageFeaturesAdapter.DecodeProviderHandle(Links[0]);

		return {
			dispose: () => {
				ReleaseItem(
					Runtime,

					"language:releaseDocumentLinks",

					ProviderHandle,

					Response.cacheId,
				);
			},

			links: ReviveUris(
				Runtime,

				Links.map((Link: any) => WithHandle(Link, ProviderHandle)),
			),
		};
	},

	resolveLink: async (Link: any, Token: any) => {
		const Handle = SkyLanguageFeaturesAdapter.DecodeProviderHandle(Link);

		const ID = Link?.cacheId;

		if (Handle === undefined || ID === undefined) return Link;

		const Response = await ResolveItem(
			Runtime,

			"language:resolveDocumentLink",

			Handle,

			"id",

			ID,

			Token,
		);

		if (!Response) return Link;

		return MergeDefined(Link, ReviveUris(Runtime, Response));
	},
});
