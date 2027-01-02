/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Progress/HandleProgressStart.ts: starts a progress item; shared by `ProgressStart`, `ProgressBegin` and `NotificationProgressBegin`.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Progress/HandleProgressStart
 */

import type ProgressTerminalWorkSpaceRuntime from "../../Type/ProgressTerminalWorkSpaceRuntime.js";
import StartCancellableProgress from "./StartCancellableProgress.js";

/** Start a progress item; shared by `ProgressStart`, `ProgressBegin` and `NotificationProgressBegin`. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	Raw: unknown,
): void => {
	const { ShowProgress } = Runtime.Dependencies;

	const { id, handle, title, cancellable } = Raw as {
		id?: string;

		handle?: string | number;

		title?: string;

		cancellable?: boolean;
	};

	const ID = String(id ?? handle ?? "");

	if (cancellable === true && StartCancellableProgress(Runtime, ID, title))
		return;

	ShowProgress(ID, title, cancellable);
};
