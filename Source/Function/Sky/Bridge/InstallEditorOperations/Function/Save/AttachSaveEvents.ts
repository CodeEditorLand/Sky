/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Save/AttachSaveEvents.ts: attaches the `textFile:save` forwarder once the text-file service's save event is exposed.
 *
 * @module Bridge/InstallEditorOperations/Function/Save/AttachSaveEvents
 */

import { SkyEditorOperationsAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/EditorOperations.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

// ---- onDidSaveTextDocument (workbench in-editor saves) ----
// `ITextFileService` (exposed as `__CEL_SERVICES__.TextFile`) fires
// `files.onDidSave` when the workbench saves a model (Cmd+S, save-all,
// auto-save). The buffered save path (file:open / fd write / file:close)
// never reaches Mountain's `$acceptModelSaved` notification - only the
// unbuffered `file:writeFile` path fires it - so forward the save via
// the existing `textFile:save` wire method (stat-only save hint;
// `Model/TextfileSave.rs`).

/**
 * Attaches the `textFile:save` forwarder once `ITextFileService`'s save
 * event is exposed. Idempotent for late `cel:services-ready`.
 */
export default (Runtime: EditorOperationsRuntime): void => {
	const { GetServices, Invoke } = Runtime.Dependencies;

	if (
		Runtime.SaveAttached ||
		SkyEditorOperationsAdapter.NativeExtensionHostOwns()
	)
		return;

	try {
		const TextFile = ReadCelService<any>(
			CelServiceKey.TextFile,
			GetServices(),
		);

		const OnDidSave = TextFile?.files?.onDidSave ?? TextFile?.onDidSave;

		if (typeof OnDidSave === "function") {
			Runtime.SaveAttached = true;

			OnDidSave((E: any) => {
				try {
					const Resource = E?.model?.resource ?? E?.resource;

					const URI = Resource?.toString?.() ?? null;

					if (!URI) return;

					Invoke("MountainIPCInvoke", {
						method: "textFile:save",
						params: [
							{
								external: URI,
								fsPath: Resource?.fsPath,
								path: Resource?.path,
								versionId:
									E?.model?.textEditorModel?.getVersionId?.() ??
									undefined,
							},
						],
					}).catch(() => {});
				} catch {
					/* swallow */
				}
			});
		}
	} catch {
		/* ITextFileService absent at install */
	}
};
