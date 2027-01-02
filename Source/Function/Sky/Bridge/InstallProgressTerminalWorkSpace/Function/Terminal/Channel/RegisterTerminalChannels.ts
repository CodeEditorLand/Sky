/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Channel/RegisterTerminalChannels.ts: registers the terminal resize/create/data/exit/property-changed channels.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Channel/RegisterTerminalChannels
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";

import HandleTerminalResize from "./HandleTerminalResize.js";

import HandleTerminalCreate from "./HandleTerminalCreate.js";

import HandleTerminalData from "./HandleTerminalData.js";

import HandleTerminalExit from "./HandleTerminalExit.js";

import HandleTerminalPropertyChanged from "./HandleTerminalPropertyChanged.js";

/** Registers the terminal resize/create/data/exit/property-changed channels. */
export default async (Runtime: ProgressTerminalWorkSpaceRuntime): Promise<void> => {
	const Register = Runtime.Dependencies.Register;

	await Register(SkyEvent.TerminalResize, HandleTerminalResize);

	await Register(SkyEvent.TerminalCreate, (Raw: unknown) =>
		HandleTerminalCreate(Runtime, Raw),
	);

	await Register(SkyEvent.TerminalData, (Raw: unknown) =>
		HandleTerminalData(Runtime, Raw),
	);

	await Register(SkyEvent.TerminalExit, (Raw: unknown) =>
		HandleTerminalExit(Runtime, Raw),
	);

	await Register(SkyEvent.TerminalPropertyChanged, (Raw: unknown) =>
		HandleTerminalPropertyChanged(Runtime, Raw),
	);
};
