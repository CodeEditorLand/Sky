/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Progress/HandleProgressEnd.ts: finishes a progress item; shared by `ProgressComplete`, `ProgressEnd` and `NotificationProgressEnd`.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Progress/HandleProgressEnd
 */

import type ProgressTerminalWorkSpaceRuntime from "../../Type/ProgressTerminalWorkSpaceRuntime.js";
import EndCancellableProgress from "./EndCancellableProgress.js";

/** Finish a progress item; shared by `ProgressComplete`, `ProgressEnd` and `NotificationProgressEnd`. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	Raw: unknown,
): void => {
	const { DismissProgress } = Runtime.Dependencies;

	const { id, handle } = Raw as {
		id?: string;

		handle?: string | number;
	};

	const ID = String(id ?? handle ?? "");

	if (EndCancellableProgress(Runtime, ID)) return;

	DismissProgress(ID);
};
