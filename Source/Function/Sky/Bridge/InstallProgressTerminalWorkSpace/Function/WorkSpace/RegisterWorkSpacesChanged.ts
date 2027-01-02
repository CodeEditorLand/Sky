/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/WorkSpace/RegisterWorkSpacesChanged.ts: registers the `sky://workspaces/changed` relay handler.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/WorkSpace/RegisterWorkSpacesChanged
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type ProgressTerminalWorkSpaceRuntime from "../../Type/ProgressTerminalWorkSpaceRuntime.js";
import HandleWorkSpacesChanged from "./HandleWorkSpacesChanged.js";

/** Registers the `sky://workspaces/changed` relay handler. */
export default async (
	Runtime: ProgressTerminalWorkSpaceRuntime,
): Promise<void> => {
	const { Register } = Runtime.Dependencies;

	await Register(
		SkyEvent.WorkSpacesChanged,

		HandleWorkSpacesChanged,
	);
};
