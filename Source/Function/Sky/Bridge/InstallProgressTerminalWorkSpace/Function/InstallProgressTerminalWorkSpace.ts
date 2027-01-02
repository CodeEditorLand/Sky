/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/InstallProgressTerminalWorkSpace.ts: installs the progress, terminal and workspace channel handlers.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/InstallProgressTerminalWorkSpace
 */

import type InstallProgressTerminalWorkSpaceDependencies from "../Type/InstallProgressTerminalWorkSpaceDependencies.js";

import CreateProgressTerminalWorkSpaceRuntime from "./CreateProgressTerminalWorkSpaceRuntime.js";

import RegisterProgressHandlers from "./Progress/RegisterProgressHandlers.js";

import RegisterTerminalCommands from "./Terminal/Channel/RegisterTerminalCommands.js";

import PublishTerminalProviderState from "./Provider/State/PublishTerminalProviderState.js";

import RegisterTerminalChannels from "./Terminal/Channel/RegisterTerminalChannels.js";

import InstallTerminalTracking from "./Terminal/Tracking/InstallTerminalTracking.js";

import RegisterWorkSpacesChanged from "./WorkSpace/RegisterWorkSpacesChanged.js";

/** Register the progress, terminal and workspace handlers on the shared Sky bridge. */
export default async (
	Dependencies: InstallProgressTerminalWorkSpaceDependencies,
): Promise<void> => {
	const Runtime = CreateProgressTerminalWorkSpaceRuntime(Dependencies);

	await RegisterProgressHandlers(Runtime);

	await RegisterTerminalCommands(Runtime);

	PublishTerminalProviderState(Runtime);

	await RegisterTerminalChannels(Runtime);

	InstallTerminalTracking(Runtime);

	await RegisterWorkSpacesChanged(Runtime);
};
