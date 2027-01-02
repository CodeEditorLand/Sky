/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Register/RegisterNotebookChannels.ts: registers the three live Mountain-origin notebook lifecycle channels in installer order
 *
 * @module Bridge/InstallNotebooks/Function/Register/RegisterNotebookChannels
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type Handler from "../../Type/Handler.js";

import HandleNotebookCellStatusBar from "../Handler/HandleNotebookCellStatusBar.js";

import HandleNotebookClosed from "../Handler/HandleNotebookClosed.js";

import HandleNotebookOpened from "../Handler/HandleNotebookOpened.js";

/** Registers the three live Mountain-origin notebook lifecycle channels. */
const RegisterNotebookChannels = async (
	Register: (Channel: string, Handler: Handler) => Promise<void>,

	NativeExtensionHostOwnsNotebooks: boolean,
): Promise<void> => {
	await Register(SkyEvent.NotebookOpened, (Payload: any): void => {
		HandleNotebookOpened(Payload, NativeExtensionHostOwnsNotebooks);
	});

	await Register(SkyEvent.NotebookClosed, HandleNotebookClosed);

	await Register(SkyEvent.NotebookCellStatusBar, HandleNotebookCellStatusBar);
};

export default RegisterNotebookChannels;

