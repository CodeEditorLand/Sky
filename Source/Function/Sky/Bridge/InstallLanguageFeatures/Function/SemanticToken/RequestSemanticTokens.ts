/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/SemanticToken/RequestSemanticTokens.ts: starts `TokensRequested(previousResultId)`, keeping the last cache.
 *
 * @module Bridge/InstallLanguageFeatures/Function/SemanticToken/RequestSemanticTokens
 */

import type LanguageFeatureRuntime from "../../Type/LanguageFeatureRuntime.js";

/** Starts `TokensRequested(previousResultId)`, keeping the last cache. */
export default (
	Runtime: LanguageFeatureRuntime,

	Key: string,

	PreviousResultID: string | null,

	Handle?: number,
): void => {
	const Previous = Runtime.SemanticTokenStates.get(Key);

	Runtime.SemanticTokenStates.set(Key, {
		handle: Handle ?? Previous?.handle,

		phase: "TokensRequested",

		previousResultId: PreviousResultID,

		rawResultId: Previous?.rawResultId ?? "",

		resultId: Previous?.resultId ?? "",

		tokens: Previous?.tokens,
	});
};
