/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Progress/HandleProgressUpdate.ts: reports progress; shared by `ProgressUpdate`, `ProgressReport` and `NotificationProgressUpdate`.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Progress/HandleProgressUpdate
 */

import type ProgressTerminalWorkSpaceRuntime from "../../Type/ProgressTerminalWorkSpaceRuntime.js";

/** Report progress; shared by `ProgressUpdate`, `ProgressReport` and `NotificationProgressUpdate`. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	Raw: unknown,
): void => {
	const { UpdateProgress } = Runtime.Dependencies;

	const { id, handle, message, increment } = Raw as {
		id?: string;

		handle?: string | number;

		message?: string;

		increment?: number;
	};

	const ID = String(id ?? handle ?? "");

	const Entry = Runtime.CancellableProgress.get(ID);

	if (Entry) {
		if (Entry.Report) {
			try {
				Entry.Report.report({ increment, message });
			} catch {
				/* swallow */
			}
		} else {
			// The task callback has not run yet; replay this report when it
			// attaches instead of dropping the update.
			Entry.Pending = { increment, message };
		}

		return;
	}

	UpdateProgress(ID, message, increment);
};
