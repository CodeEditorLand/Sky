/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Type/SemanticTokenState.ts: one cached semantic-token result for a document or range.
 *
 * @module Bridge/InstallLanguageFeatures/Type/SemanticTokenState
 */

import type SemanticTokenPhase from "./SemanticTokenPhase.js";

/** One cached semantic-token result for a document (full) or range. */
export default interface SemanticTokenState {
	/** Current phase of the request/cache state machine. */
	phase: SemanticTokenPhase;

	/** ExtHost adapter result id (numeric string) of the last result. */
	rawResultId: string;

	/** Result id returned to Monaco (handle-scoped for full tokens). */
	resultId: string;

	/** Previous result id carried by the in-flight request, when any. */
	previousResultId: string | null;

	/** Provider handle that produced the cached result. */
	handle?: number;

	/** Normalized token data/edits retained for the cache. */
	tokens?: any;
}
