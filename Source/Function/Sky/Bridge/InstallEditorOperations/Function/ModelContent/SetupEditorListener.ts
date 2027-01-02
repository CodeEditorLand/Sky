/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/ModelContent/SetupEditorListener.ts: wires a debounced content listener onto one editor and stores its disposable.
 *
 * @module Bridge/InstallEditorOperations/Function/ModelContent/SetupEditorListener
 */

import {
	CreateDebounce,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";
import type ModelContentState from "../../Type/ModelContentState.js";
import FlushChanges from "./FlushChanges.js";
import NormalizeChanges from "./NormalizeChanges.js";

/** Wires a debounced content listener onto `Ed` once and stores its disposable. */
export default (
	Runtime: EditorOperationsRuntime,
	State: ModelContentState,
	Ed: any,
): void => {
	if (!Ed || (Ed as any).__celContentListened) return;

	(Ed as any).__celContentListened = true;

	const D = Ed.onDidChangeModelContent?.((E: any) => {
		const Model = Ed?.getModel?.();

		const URI = Model?.uri?.toString?.() ?? "";

		if (!URI) return;

		const Version =
			typeof E?.versionId === "number"
				? E.versionId
				: (Model?.getVersionId?.() ?? 1);

		// Dedupe by version: repeated events for the same model
		// version carry nothing new.
		const Flushed = State.LastFlushedVersion.get(URI);

		if (Flushed !== undefined && Version <= Flushed) return;

		const Changes = NormalizeChanges(E?.changes);

		if (!Changes.length) {
			// No delta available: this window must send full text.
			State.PendingBatches.delete(URI);

			State.ForceFull.add(URI);
		} else if (!State.ForceFull.has(URI)) {
			const Queued = State.PendingBatches.get(URI) ?? [];

			const Last = Queued.length
				? Queued[Queued.length - 1]!.version
				: undefined;

			if (Last !== undefined && Version <= Last) return;

			Queued.push({ changes: Changes, version: Version });

			State.PendingBatches.set(URI, Queued);
		}

		let Pending = State.PendingChanges.get(URI);

		if (Pending === undefined) {
			Pending = CreateDebounce<[]>(
				SystemClock,

				() => {
					State.PendingChanges.delete(URI);

					FlushChanges(Runtime, State, Ed);
				},

				300,
			);

			State.PendingChanges.set(URI, Pending);
		}

		Pending.Trigger();
	});

	// IDisposable from Monaco is either { dispose() } or a function.
	if (D && typeof D.dispose === "function") {
		State.ContentDisposables.set(Ed, () => D.dispose());
	} else if (typeof D === "function") {
		State.ContentDisposables.set(Ed, D);
	}
};
