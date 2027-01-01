/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/SemanticToken/PreviousSemanticResultOf.ts: resolves the previous result id to forward for a document/range key.
 *
 * @module Bridge/InstallLanguageFeatures/Function/SemanticToken/PreviousSemanticResultOf
 */

import SemanticResultIDOf from "./SemanticResultIDOf.js";

import type LanguageFeatureRuntime from "../../Type/LanguageFeatureRuntime.js";

/**
 * Resolves the previous result id to forward for `Key`: only the last
 * result id returned to Monaco for that document/range is accepted.
 */
export default (
	Runtime: LanguageFeatureRuntime,

	Key: string,

	LastResultID: any,
): { handle?: number; raw: string | null } => {
	const State = Runtime.SemanticTokenStates.get(Key);

	if (
		!State ||
		State.resultId === "" ||
		State.rawResultId === "" ||
		LastResultID === undefined ||
		LastResultID === null
	) {
		return { raw: null };
	}

	const Last = String(LastResultID);

	if (Last !== State.resultId && Last !== State.rawResultId) {
		return { raw: null };
	}

	const Raw = SemanticResultIDOf(State.rawResultId);

	return Raw === null
		? { raw: null }
		: { handle: State.handle, raw: Raw };
};
