/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/TabClose/RequestCloseEditors.ts: requests the workbench close of the given editors in one group.
 *
 * @module Bridge/InstallEditorOperations/Function/TabClose/RequestCloseEditors
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

/** Requests the workbench close of the given editors in one group. */
export default (
	Runtime: EditorOperationsRuntime,

	Group: any,

	Editors: any[],

	PreserveFocus: boolean,
): Promise<unknown> | undefined => {
	const { GetServices } = Runtime.Dependencies;

	if (!Group || !Editors.length) return undefined;

	const Options = { preserveFocus: PreserveFocus };

	try {
		if (typeof Group.closeEditors === "function") {
			return Promise.resolve(
				Group.closeEditors(Editors, Options),
			).catch(() => {});
		}
	} catch {
		/* fall through to the editor service */
	}

	try {
		const Services = GetServices() as any;

		const EditorService =
			ReadCelService<any>(CelServiceKey.Editor, Services) ??
			ReadCelService<any>(CelServiceKey.EditorService, Services);

		if (typeof EditorService?.closeEditors === "function") {
			return Promise.resolve(
				EditorService.closeEditors(
					Editors.map((Editor) => ({
						editor: Editor,
						groupId: Group.id,
					})),

					Options,
				),
			).catch(() => {});
		}

		if (typeof EditorService?.closeEditor === "function") {
			return Promise.all(
				Editors.map((Editor) =>
					Promise.resolve(
						EditorService.closeEditor(
							{ editor: Editor, groupId: Group.id },

							Options,
						),
					).catch(() => {}),
				),
			);
		}
	} catch {
		/* editor service unavailable */
	}

	try {
		if (typeof Group.closeEditor === "function") {
			return Promise.all(
				Editors.map((Editor) =>
					Promise.resolve(
						Group.closeEditor(Editor, Options),
					).catch(() => {}),
				),
			);
		}
	} catch {
		/* no close service exposed */
	}

	return undefined;
};
