/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/ShellIntegration/MergeOSC633.ts: prepends a pending unterminated OSC 633 sequence and holds a new trailing partial sequence for the next chunk.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/ShellIntegration/MergeOSC633
 */

import type ProgressTerminalWorkSpaceRuntime from "../../Type/ProgressTerminalWorkSpaceRuntime.js";
import MaxOSC633Tail from "../../Value/MaxOSC633Tail.js";

/**
 * Prepends a pending unterminated OSC 633 sequence and holds a new
 * trailing partial sequence for the next chunk; returns the parseable part.
 */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	ID: number,
	Data: string,
): string => {
	const Combined = (Runtime.PendingOSC633.get(ID) ?? "") + Data;

	const Start = Combined.lastIndexOf("\x1b]");

	if (Start >= 0 && Combined.indexOf("\x07", Start) === -1) {
		const Tail = Combined.slice(Start);

		if (Tail.length <= MaxOSC633Tail) {
			Runtime.PendingOSC633.set(ID, Tail);

			return Combined.slice(0, Start);
		}

		Runtime.PendingOSC633.delete(ID);

		return Combined;
	}

	Runtime.PendingOSC633.delete(ID);

	return Combined;
};
