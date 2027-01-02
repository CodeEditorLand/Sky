/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/DocumentRangeSemanticTokensProvider.ts: wildcard range semantic-token provider with cached previous-result state.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/DocumentRangeSemanticTokensProvider
 */

import { SkyLanguageFeaturesAdapter } from "../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";
import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import CacheSemanticTokens from "../Function/SemanticToken/CacheSemanticTokens.js";
import NormalizeSemanticTokens from "../Function/SemanticToken/NormalizeSemanticTokens.js";
import RequestSemanticTokens from "../Function/SemanticToken/RequestSemanticTokens.js";
import SemanticResultIDOf from "../Function/SemanticToken/SemanticResultIDOf.js";
import SemanticTokenRangeKey from "../Function/SemanticToken/SemanticTokenRangeKey.js";
import SemanticTokenRangePositions from "../Function/SemanticToken/SemanticTokenRangePositions.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";
import SemanticTokenLegend from "../Value/SemanticTokenLegend.js";

/** Wildcard range semantic-token provider with cached previous-result state. */
export default (Runtime: LanguageFeatureRuntime) => ({
	getLegend: () => SemanticTokenLegend,

	provideDocumentRangeSemanticTokens: async (
		Model: any,

		Range: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return null;

		const Key = SemanticTokenRangeKey(URI, Range);

		const Positions = SemanticTokenRangePositions(Range);

		const Previous = Runtime.SemanticTokenStates.get(Key);

		const PreviousRaw =
			Previous && Previous.phase !== "TokensRequested"
				? SemanticResultIDOf(Previous.rawResultId)
				: null;

		RequestSemanticTokens(
			Runtime,

			Key,

			PreviousRaw,

			Previous?.handle,
		);

		const Payload: Record<string, unknown> = {
			range: Positions,

			uri: URI,
		};

		if (PreviousRaw !== null) {
			Payload["previousResultId"] = PreviousRaw;
		}

		const Response = await InvokeFeature(
			Runtime,

			"language:provideDocumentRangeSemanticTokens",

			Payload,

			Token,
		);

		const Normalized = NormalizeSemanticTokens(Response);

		const ProviderHandle =
			SkyLanguageFeaturesAdapter.DecodeProviderHandle(Response);

		const RawResultID =
			Normalized &&
			Normalized.resultId !== undefined &&
			Normalized.resultId !== null
				? String(Normalized.resultId)
				: null;

		CacheSemanticTokens(
			Runtime,

			Key,

			RawResultID,

			RawResultID,

			ProviderHandle,

			Normalized,

			PreviousRaw,
		);

		return Normalized;
	},
});
