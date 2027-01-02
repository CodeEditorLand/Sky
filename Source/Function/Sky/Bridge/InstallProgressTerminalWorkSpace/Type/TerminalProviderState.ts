/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Type/TerminalProviderState.ts: per-provider callback state entry with optional error.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Type/TerminalProviderState
 */

import type TerminalProviderPhase from "./TerminalProviderPhase.js";

/** Per-provider callback lifecycle state with the last recorded error, when any. */
export default interface TerminalProviderState {
	/** Current lifecycle phase of the provider callback. */
	phase: TerminalProviderPhase;

	/** Explicit registration/callback error for this provider, when any. */
	error?: string;
}
