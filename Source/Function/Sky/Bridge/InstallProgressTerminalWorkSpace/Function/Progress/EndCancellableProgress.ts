/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Progress/EndCancellableProgress.ts: resolves and drops a tracked cancellable entry; `false` when the id is not tracked.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Progress/EndCancellableProgress
 */

import type ProgressTerminalWorkSpaceRuntime from "../../Type/ProgressTerminalWorkSpaceRuntime.js";

/** Resolve and drop a tracked cancellable entry; `false` when the id is not tracked. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	ID: string,
): boolean => {
	const Entry = Runtime.CancellableProgress.get(ID);

	if (!Entry) return false;

	Runtime.CancellableProgress.delete(ID);

	try {
		Entry.Resolve();
	} catch {
		/* swallow */
	}

	return true;
};
