/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/WorkspaceSymbolProvider.ts: workspace-symbol provider over the separate `WorkspaceSymbolProviderRegistry`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/WorkspaceSymbolProvider
 */

import { SkyLanguageFeaturesAdapter } from "../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";
import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ReleaseItem from "../Function/Invoke/ReleaseItem.js";
import ResolveItem from "../Function/Invoke/ResolveItem.js";
import ArrayOf from "../Function/Normalize/ArrayOf.js";
import MergeDefined from "../Function/Normalize/MergeDefined.js";
import ReviveUris from "../Function/Normalize/ReviveUris.js";
import WithHandle from "../Function/Normalize/WithHandle.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/**
 * Workspace symbols live on a separate workbench registry
 * (`WorkspaceSymbolProviderRegistry`), not `ILanguageFeaturesService`; its
 * `register(provider)` takes the provider as the only argument.
 */
export default (Runtime: LanguageFeatureRuntime) => {
	let LastWorkspaceSymbolHandle: number | undefined;

	let LastWorkspaceSymbolCacheID: any;

	return {
		provideWorkspaceSymbols: async (Query: any, Token: any) => {
			ReleaseItem(
				Runtime,

				"language:releaseWorkspaceSymbols",

				LastWorkspaceSymbolHandle,

				LastWorkspaceSymbolCacheID,
			);

			LastWorkspaceSymbolHandle = undefined;

			LastWorkspaceSymbolCacheID = undefined;

			const Response = await InvokeFeature(
				Runtime,

				"language:provideWorkspaceSymbols",

				{
					query:
						typeof Query === "string"
							? Query
							: (Query?.query ?? ""),
				},

				Token,
			);

			if (!Response) return [];

			const Symbols = ArrayOf(Response, "symbols");

			const ProviderHandle =
				SkyLanguageFeaturesAdapter.DecodeProviderHandle(Response) ??
				SkyLanguageFeaturesAdapter.DecodeProviderHandle(Symbols[0]);

			LastWorkspaceSymbolHandle = ProviderHandle;

			LastWorkspaceSymbolCacheID = Response.cacheId;

			return ReviveUris(
				Runtime,

				Symbols.map((Symbol: any) =>
					WithHandle(Symbol, ProviderHandle),
				),
			);
		},

		resolveWorkspaceSymbol: async (Symbol: any, Token: any) => {
			const Handle =
				SkyLanguageFeaturesAdapter.DecodeProviderHandle(Symbol);

			if (Handle === undefined || Symbol?.cacheId === undefined) {
				return Symbol;
			}

			const Response = await ResolveItem(
				Runtime,

				"language:resolveWorkspaceSymbol",

				Handle,

				"symbol",

				Symbol,

				Token,
			);

			if (!Response) return Symbol;

			return MergeDefined(Symbol, ReviveUris(Runtime, Response));
		},
	};
};
