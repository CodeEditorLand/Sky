/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/ModelContent/AttachModelContent.ts: attaches Monaco model-content forwarding (debounced incremental `sky:model:contentChanged`) once the code-editor service is exposed.
 *
 * @module Bridge/InstallEditorOperations/Function/ModelContent/AttachModelContent
 */

import { SkyEditorOperationsAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/EditorOperations.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

import CreateModelContentState from "./CreateModelContentState.js";
import SetupEditorListener from "./SetupEditorListener.js";

/**
 * Attaches Monaco model-content forwarding (debounced incremental
 * `sky:model:contentChanged`) once `ICodeEditorService` is exposed.
 * Idempotent so a late `cel:services-ready` re-attaches the listeners.
 */
export default (Runtime: EditorOperationsRuntime): void => {
	const { GetServices } = Runtime.Dependencies;

	if (Runtime.ModelContentAttached) return;

	try {
		const CodeEditorService = ReadCelService<any>(
			CelServiceKey.CodeEditorService,
			GetServices(),
		);

		if (
			!CodeEditorService ||
			SkyEditorOperationsAdapter.NativeExtensionHostOwns()
		)
			return;

		Runtime.ModelContentAttached = true;

		// Wire Monaco model content changes → Mountain → Cocoon `onDidChangeTextDocument`.
		// Debounce at 300ms per model so fast typists don't flood Mountain with IPC.
		// This is the critical path for LSP (diagnostics, completions, etc.) to see
		// up-to-date content.
		//
		// Sending the whole document on every flush made each keystroke burst
		// O(document) over IPC. Accumulate the per-event `e.changes` batches and
		// ship them incrementally instead; full text is only sent when a delta
		// cannot be trusted (first flush, empty/oversized delta, invoke error).
		const State = CreateModelContentState();

		// Wire into all currently-open editors
		const ExistingEditors: any[] =
			CodeEditorService.listCodeEditors?.() ?? [];

		for (const Ed of ExistingEditors) {
			try {
				SetupEditorListener(Runtime, State, Ed);
			} catch {}
		}

		// Wire into future editors
		CodeEditorService.onCodeEditorAdd?.((Ed: any) => {
			try {
				SetupEditorListener(Runtime, State, Ed);
			} catch {}
		});

		// Dispose the content listener and drop the per-URI bookkeeping
		// when an editor goes away; clearing the flag lets a re-added
		// editor be re-wired.
		CodeEditorService.onCodeEditorRemove?.((Ed: any) => {
			try {
				const URI = Ed?.getModel?.()?.uri?.toString?.() ?? "";

				if (URI) {
					const Pending = State.PendingChanges.get(URI);

					Pending?.Dispose();

					State.PendingChanges.delete(URI);

					State.PendingBatches.delete(URI);

					State.ForceFull.delete(URI);

					State.LastFlushedVersion.delete(URI);
				}

				State.ContentDisposables.get(Ed)?.();

				State.ContentDisposables.delete(Ed);

				(Ed as any).__celContentListened = false;
			} catch {}
		});
	} catch {
		/* workbench events unavailable at install */
	}
};
