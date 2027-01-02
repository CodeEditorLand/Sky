/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Inset/AttachInsetCloseEvents.ts: attaches the inset editor-close forwarders once the workbench editor/group services expose `onDidCloseEditor`.
 *
 * @module Bridge/InstallEditorOperations/Function/Inset/AttachInsetCloseEvents
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";
import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";
import CloseInsetForEditor from "./CloseInsetForEditor.js";

/**
 * Attaches the inset editor-close forwarders once the workbench editor /
 * group services expose `onDidCloseEditor`. Idempotent per service so a
 * late `cel:services-ready` attaches whichever one was missing.
 */
export default (Runtime: EditorOperationsRuntime): void => {
	const { GetServices } = Runtime.Dependencies;

	try {
		const Services = GetServices() as any;

		const EditorService = ReadCelService<any>(
			CelServiceKey.Editor,

			Services,
		);

		const EditorGroupsService = ReadCelService<any>(
			CelServiceKey.EditorGroups,

			Services,
		);

		if (
			!Runtime.InsetEditorCloseAttached &&
			typeof EditorService?.onDidCloseEditor === "function"
		) {
			Runtime.InsetEditorCloseAttached = true;

			EditorService.onDidCloseEditor((Closed: any) =>
				CloseInsetForEditor(Runtime, Closed),
			);
		}

		if (
			!Runtime.InsetGroupCloseAttached &&
			typeof EditorGroupsService?.onDidCloseEditor === "function"
		) {
			Runtime.InsetGroupCloseAttached = true;

			EditorGroupsService.onDidCloseEditor((Closed: any) =>
				CloseInsetForEditor(Runtime, Closed),
			);
		}
	} catch {
		/* editor close events unavailable */
	}
};
