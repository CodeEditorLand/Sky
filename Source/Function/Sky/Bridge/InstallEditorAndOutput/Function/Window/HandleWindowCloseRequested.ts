/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Window/HandleWindowCloseRequested.ts: handles `sky://window/closeRequested` by closing the active editor or the native window.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Window/HandleWindowCloseRequested
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";
import type EditorAndOutputRuntime from "../../Type/EditorAndOutputRuntime.js";

/** Closes the active editor when one exists, otherwise the native window. */
export default async (Runtime: EditorAndOutputRuntime): Promise<void> => {
	const { GetWorkbench, Invoke } = Runtime.Dependencies;

	const Workbench = GetWorkbench();

	const Services: any = ReadCelService();

	if (
		Workbench &&
		(() => {
			try {
				const Editor = ReadCelService<any>(
					CelServiceKey.Editor,
					Services,
				);

				const Snapshot = Editor?.snapshot?.() ?? Editor;

				if (Array.isArray(Snapshot?.visibleEditors)) {
					return Snapshot.visibleEditors.length;
				}

				if (Snapshot?.activeEditor) return 1;
			} catch {
				/* fall through */
			}

			return -1;
		})() !== 0
	) {
		try {
			await Workbench.commands.executeCommand(
				"workbench.action.closeActiveEditor",
			);

			return;
		} catch {
			/* fall through to actual close */
		}
	}

	try {
		await Invoke("MountainIPCInvoke", {
			method: "nativeHost:closeWindow",
			params: [],
		});
	} catch {
		/* nothing to do; window will stay open if Mountain rejects */
	}
};
