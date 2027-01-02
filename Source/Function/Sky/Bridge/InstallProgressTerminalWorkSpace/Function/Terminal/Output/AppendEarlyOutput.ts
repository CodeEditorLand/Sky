/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Output/AppendEarlyOutput.ts: appends pre-create output for `ID`, keeping at most the trailing 64 KB.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Output/AppendEarlyOutput
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";

/** Appends pre-create output for `ID`, keeping at most the trailing 64 KB. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	ID: number,
	Data: string,
): void => {
	const Combined = (Runtime.EarlyOutput.get(ID) ?? "") + Data;

	Runtime.EarlyOutput.set(
		ID,

		Combined.length > 65536 ? Combined.slice(-65536) : Combined,
	);
};
