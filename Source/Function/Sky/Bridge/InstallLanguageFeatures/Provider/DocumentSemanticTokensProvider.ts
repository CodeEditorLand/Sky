/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/DocumentSemanticTokensProvider.ts: wildcard full-document semantic-token provider with cached previous-result state.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/DocumentSemanticTokensProvider
 */

import { SkyLanguageFeaturesAdapter } from "../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";
import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ReleaseItem from "../Function/Invoke/ReleaseItem.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import CacheSemanticTokens from "../Function/SemanticToken/CacheSemanticTokens.js";
import NormalizeSemanticTokens from "../Function/SemanticToken/NormalizeSemanticTokens.js";
import PreviousSemanticResultOf from "../Function/SemanticToken/PreviousSemanticResultOf.js";
import RequestSemanticTokens from "../Function/SemanticToken/RequestSemanticTokens.js";
import SemanticTokenFullKey from "../Function/SemanticToken/SemanticTokenFullKey.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";
import SemanticTokenLegend from "../Value/SemanticTokenLegend.js";

/** Wildcard full-document semantic-token provider with cached previous-result state. */
export default (Runtime: LanguageFeatureRuntime) => ({
	getLegend: () => SemanticTokenLegend,

	provideDocumentSemanticTokens: async (
		Model: any,

		LastResultID: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return null;

		const Key = SemanticTokenFullKey(URI);

		// The previous result id is only valid when it equals the
		// last result id returned to Monaco for this document.
		const Previous = PreviousSemanticResultOf(
			Runtime,

			Key,

			LastResultID,
		);

		RequestSemanticTokens(
			Runtime,

			Key,

			Previous.raw,

			Previous.handle,
		);

		const Response = await InvokeFeature(
			Runtime,

			"language:provideSemanticTokens",

			Previous.raw !== null
				? { previousResultId: Previous.raw, uri: URI }
				: { uri: URI },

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

		let ResultID: string | null = RawResultID;

		if (
			Normalized &&
			RawResultID !== null &&
			ProviderHandle !== undefined
		) {
			// The extHost result id is per-provider-adapter (it
			// restarts at 1 for each handle), so scope it with the
			// provider handle to keep wildcard results unique.
			const ScopedResultID = `${ProviderHandle}:${RawResultID}`;

			Runtime.SemanticTokenHandles.set(
				ScopedResultID,

				ProviderHandle,
			);

			Normalized.resultId = ScopedResultID;

			ResultID = ScopedResultID;
		}

		CacheSemanticTokens(
			Runtime,

			Key,

			RawResultID,

			ResultID,

			ProviderHandle,

			Normalized,

			Previous.raw,
		);

		return Normalized;
	},

	releaseDocumentSemanticTokens: (ResultID: any) => {
		if (ResultID === undefined || ResultID === null) return;

		const Key = String(ResultID);

		for (const [StateKey, State] of Runtime.SemanticTokenStates) {
			if (State.resultId === Key) {
				Runtime.SemanticTokenStates.delete(StateKey);
			}
		}

		let ProviderHandle = Runtime.SemanticTokenHandles.get(Key);

		let ReleaseID: any = /^\d+$/.test(Key) ? Number(Key) : Key;

		const Scoped = /^(\d+):(.+)$/.exec(Key);

		if (Scoped) {
			ProviderHandle = Number(Scoped[1]);

			ReleaseID = /^\d+$/.test(Scoped[2]!)
				? Number(Scoped[2])
				: Scoped[2];
		}

		if (ProviderHandle === undefined) return;

		Runtime.SemanticTokenHandles.delete(Key);

		ReleaseItem(
			Runtime,

			"language:releaseDocumentSemanticTokens",

			ProviderHandle,

			ReleaseID,
		);
	},
});
