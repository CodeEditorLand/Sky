/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Channel/RegisterTerminalCommands.ts: registers the terminal show/hide command channels.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Channel/RegisterTerminalCommands
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";
import TerminalCommand from "../Command/TerminalCommand.js";

/** Registers the terminal show/hide command channels. */
export default async (
	Runtime: ProgressTerminalWorkSpaceRuntime,
): Promise<void> => {
	const Register = Runtime.Dependencies.Register;

	await Register(SkyEvent.TerminalShow, () =>
		TerminalCommand(Runtime, "workbench.action.terminal.focus"),
	);

	await Register(SkyEvent.TerminalHide, () =>
		TerminalCommand(Runtime, "workbench.action.closePanel"),
	);
};
