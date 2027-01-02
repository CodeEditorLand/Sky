/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Output/FlushPendingOutput.ts: flushes buffered custom-PTY output once `xterm.raw.write` exists; returns whether the buffer drained.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Output/FlushPendingOutput
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";
import FindTerminalInstance from "../Instance/FindTerminalInstance.js";

/** Flushes buffered custom-PTY output once `xterm.raw.write` exists; returns whether the buffer drained. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	ID: number,
): boolean => {
	const Buffered = Runtime.PendingOutput.get(ID);

	if (!Buffered || Buffered.length === 0) return true;

	try {
		const Instance = FindTerminalInstance(Runtime, ID);

		const Raw = Instance?.xterm?.raw;

		const Write = Raw?.write;

		if (!Instance || typeof Write !== "function") return false;

		for (const Chunk of Buffered) {
			try {
				Write.call(Raw, Chunk);
			} catch {
				/* swallow per-chunk write failure */
			}
		}

		Runtime.PendingOutput.delete(ID);

		Runtime.PendingOutputRetries.delete(ID);

		return true;
	} catch {
		return false;
	}
};
