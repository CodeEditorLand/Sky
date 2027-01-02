/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/VisibleEditors/AttachVisibleEditorsEvents.ts: attaches visible-editor snapshot forwarding once the editor service exposes `onDidVisibleEditorsChange`.
 *
 * @module Bridge/InstallEditorOperations/Function/VisibleEditors/AttachVisibleEditorsEvents
 */

import { SkyEditorOperationsAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/EditorOperations.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

// ---- onDidChangeVisibleTextEditors ----
// Subscribe to IEditorService.onDidVisibleEditorsChange and forward
// every change as a single Mountain IPC call. Mountain then fans out
// to Cocoon as `$acceptVisibleEditorsChanged` so extensions hooking
// `vscode.window.onDidChangeVisibleTextEditors` (linters, lazy code
// lens, diagnostic clearers) react when the user opens / closes /
// switches tabs. Without this, those subscribers never fire and
// stale diagnostics accumulate against closed files.

/**
 * Attaches visible-editor snapshot forwarding once
 * `IEditorService.onDidVisibleEditorsChange` is exposed. Idempotent.
 */
export default (Runtime: EditorOperationsRuntime): void => {
	const { GetServices, Invoke } = Runtime.Dependencies;

	if (
		Runtime.VisibleEditorsAttached ||
		SkyEditorOperationsAdapter.NativeExtensionHostOwns()
	)
		return;

	try {
		const EditorService = ReadCelService<any>(
			CelServiceKey.Editor,
			GetServices(),
		);

		if (typeof EditorService?.onDidVisibleEditorsChange !== "function")
			return;

		Runtime.VisibleEditorsAttached = true;

		{
			// Dedupe consecutive identical snapshots - the workbench fires
			// `onDidVisibleEditorsChange` from multiple internal sources for
			// a single user action (active editor change, group focus change,
			// tab reorder). Sending the same URI array repeatedly produces
			// duplicated `$acceptVisibleEditorsChanged` callbacks in Cocoon
			// for every interaction, which inflates IPC traffic and (with
			// the `applyDecorations` re-run cost) shows up as input lag.
			let LastVisibleSerialized = "";

			EditorService.onDidVisibleEditorsChange(() => {
				try {
					const Visible: any[] =
						EditorService.visibleTextEditorControls ??
						EditorService.visibleEditorPanes ??
						[];

					const URIs: string[] = [];

					for (const Pane of Visible) {
						try {
							const URI =
								Pane?.getModel?.()?.uri?.toString?.() ??
								Pane?.input?.resource?.toString?.() ??
								Pane?.input?.editorInput?.resource?.toString?.();

							if (URI) URIs.push(URI);
						} catch {
							/* one pane failed, keep iterating */
						}
					}

					const Serialized = URIs.join("\n");

					if (Serialized === LastVisibleSerialized) return;

					LastVisibleSerialized = Serialized;

					Invoke("MountainIPCInvoke", {
						method: "sky:editor:visibleChanged",
						params: [{ uris: URIs }],
					}).catch(() => {});
				} catch {
					/* swallow - workbench may be tearing down */
				}
			});
		}
	} catch {
		/* IEditorService absent at install */
	}
};
