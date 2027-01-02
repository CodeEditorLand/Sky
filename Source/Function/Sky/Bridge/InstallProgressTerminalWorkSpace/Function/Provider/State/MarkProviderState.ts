/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Provider/State/MarkProviderState.ts: records one provider phase transition, preserving any prior error.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Provider/State/MarkProviderState
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";

import type TerminalProviderPhase from "../../../Type/TerminalProviderPhase.js";

/** Records one provider phase transition, preserving any prior error. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	Key: string,

	Phase: TerminalProviderPhase,
): void => {
	const Previous = Runtime.ProviderStates.get(Key);

	Runtime.ProviderStates.set(Key, {
		error: Phase === "Requested" ? Previous?.error : undefined,
		phase: Phase,
	});

	if (Phase !== "Requested") {
		Runtime.ProviderErrors.delete(Key);
	}
};
