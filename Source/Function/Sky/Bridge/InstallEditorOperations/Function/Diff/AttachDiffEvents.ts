/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Diff/AttachDiffEvents.ts: attaches the `sky:editor:diffInformationChanged` forwarder once the editor service's active-editor event is exposed.
 *
 * @module Bridge/InstallEditorOperations/Function/Diff/AttachDiffEvents
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

// ---- onDidChangeTextEditorDiffInformation ----
// When the active editor pane is a diff editor (file vs git index,
// vs disk, vs HEAD, ...), Monaco's diff widget exposes `onDidUpdateDiff`
// which fires once the diff computation settles. Stock VS Code
// re-emits this as `vscode.window.onDidChangeTextEditorDiffInformation`
// so extensions surfacing diff-relative annotations (GitLens, Pull
// Requests, Git Graph) can refresh their inline counters.
//
// We subscribe at active-editor changes: each time the user opens a
// diff (or moves between diffs), check whether the active pane's
// control quacks like a diff editor and hook `onDidUpdateDiff`. The
// per-diff disposable is dropped on the next active-editor change.

/**
 * Attaches the diff-information forwarder
 * (`sky:editor:diffInformationChanged`) once
 * `IEditorService.onDidActiveEditorChange` is exposed. Idempotent.
 */
export default (Runtime: EditorOperationsRuntime): void => {
	const { GetServices, Invoke } = Runtime.Dependencies;

	if (Runtime.DiffAttached) return;

	try {
		const EditorService = ReadCelService<any>(
			CelServiceKey.Editor,
			GetServices(),
		);

		if (typeof EditorService?.onDidActiveEditorChange !== "function")
			return;

		Runtime.DiffAttached = true;

		{
			let DiffDisposable: (() => void) | null = null;

			/** Re-hooks the active diff editor control, tearing down the previous subscription first. */
			const HookDiff = () => {
				// Tear down any previous diff subscription so we never
				// accumulate listeners across editor switches.
				try {
					DiffDisposable?.();
				} catch {
					/* swallow */
				}

				DiffDisposable = null;

				try {
					const Control =
						EditorService.activeEditorPane?.getControl?.();

					// Diff widgets expose both `getOriginalEditor()` and
					// `getModifiedEditor()` plus `onDidUpdateDiff`.
					if (
						!Control ||
						typeof Control.onDidUpdateDiff !== "function" ||
						typeof Control.getModifiedEditor !== "function"
					) {
						return;
					}

					const ModifiedURI =
						Control.getModifiedEditor()

							?.getModel?.()

							?.uri?.toString?.() ?? null;

					const OriginalURI =
						Control.getOriginalEditor?.()

							?.getModel?.()

							?.uri?.toString?.() ?? null;

					/** Sends the current line changes and diff URIs to Mountain. */
					const Emit = () => {
						try {
							// `getLineChanges()` returns the diff hunk
							// array (or null while a computation is in
							// flight). The shape mirrors VS Code's
							// `LineChange[]`: `{
							//   originalStartLineNumber,
							//   originalEndLineNumber,
							//   modifiedStartLineNumber,
							//   modifiedEndLineNumber,
							//   charChanges?
							// }`.
							const Changes =
								typeof Control.getLineChanges === "function"
									? (Control.getLineChanges() ?? [])
									: [];

							Invoke("MountainIPCInvoke", {
								method: "sky:editor:diffInformationChanged",
								params: [
									{
										changes: Changes,
										modifiedUri: ModifiedURI,
										originalUri: OriginalURI,
									},
								],
							}).catch(() => {});
						} catch {
							/* swallow */
						}
					};

					// Emit once at hook-time (initial diff is settled by
					// the time `onDidActiveEditorChange` fires for a diff
					// pane), then again on every recomputation.
					Emit();

					const D = Control.onDidUpdateDiff(Emit);

					if (D && typeof D.dispose === "function") {
						DiffDisposable = () => D.dispose();
					} else if (typeof D === "function") {
						DiffDisposable = D;
					}
				} catch {
					/* swallow - diff editor may have torn down mid-hook */
				}
			};

			EditorService.onDidActiveEditorChange(HookDiff);

			// And hook the current active pane on first wire-up so a diff
			// that was already open at boot fires immediately.
			HookDiff();
		}
	} catch {
		/* IEditorService absent at install */
	}
};
