/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/SemanticToken/CacheSemanticTokens.ts: records `Provided(resultId/tokens)` and moves the entry to `Cached`.
 *
 * @module Bridge/InstallLanguageFeatures/Function/SemanticToken/CacheSemanticTokens
 */

import type LanguageFeatureRuntime from "../../Type/LanguageFeatureRuntime.js";

/** Records `Provided(resultId/tokens)` and moves the entry to `Cached`. */
export default (
	Runtime: LanguageFeatureRuntime,

	Key: string,

	RawResultID: string | null,

	ResultID: string | null,

	Handle: number | undefined,

	Tokens: any,

	PreviousResultID: string | null,
): void => {
	const State: SemanticTokenState = {
		handle: Handle,

		phase: "Provided",

		previousResultId: PreviousResultID,

		rawResultId: RawResultID ?? "",

		resultId: ResultID ?? "",

		tokens: Tokens,
	};

	Runtime.SemanticTokenStates.set(Key, State);

	if (RawResultID !== null && ResultID !== null) State.phase = "Cached";
};
