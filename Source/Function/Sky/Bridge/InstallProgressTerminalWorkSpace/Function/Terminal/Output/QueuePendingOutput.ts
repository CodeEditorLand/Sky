/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Output/QueuePendingOutput.ts: buffers one custom-PTY output chunk and flushes as soon as `xterm.raw` accepts it.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Output/QueuePendingOutput
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";
import FlushPendingOutput from "./FlushPendingOutput.js";
import SchedulePendingOutputFlush from "./SchedulePendingOutputFlush.js";

/** Buffers one custom-PTY output chunk and flushes as soon as `xterm.raw` accepts it. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	ID: number,
	Data: string,
): void => {
	const Buffered = Runtime.PendingOutput.get(ID) ?? [];

	Buffered.push(Data);

	Runtime.PendingOutput.set(ID, Buffered);

	if (!FlushPendingOutput(Runtime, ID))
		SchedulePendingOutputFlush(Runtime, ID);
};
