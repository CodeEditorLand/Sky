/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Command/TerminalCommand.ts: executes a workbench command by id, discarding its promise and any rejection.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Command/TerminalCommand
 */

import type ExecResult from "../../../Type/ExecResult.js";

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";

/** Execute a workbench command by id, discarding its promise and any rejection. */
export default (Runtime: ProgressTerminalWorkSpaceRuntime, ID: string): void => {
	const { GetWorkbench } = Runtime.Dependencies;

	const Result = GetWorkbench()?.commands.executeCommand(
		ID,
	) as ExecResult;

	Result?.catch?.(() => undefined);
};
