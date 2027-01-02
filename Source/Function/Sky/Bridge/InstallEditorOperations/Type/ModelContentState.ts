/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Type/ModelContentState.ts: per-attach model-content accumulator state shared by the model-content leaves.
 *
 * @module Bridge/InstallEditorOperations/Type/ModelContentState
 */

import type { Debounce } from "@codeeditorland/common/Target/Function/Clock.js";

/** Per-attach model-content accumulator state shared by the model-content leaves. */
export default interface ModelContentState {
	/** Debounced flush per model URI. */
	PendingChanges: Map<string, Debounce<[]>>;

	/** Last version id shipped per URI. */
	LastFlushedVersion: Map<string, number>;

	/** Ordered batches accumulated during the debounce window. */
	PendingBatches: Map<string, Array<{ changes: any[]; version: number }>>;

	/** URIs whose pending window must fall back to full text. */
	ForceFull: Set<string>;

	/** Content-listener disposables keyed per editor. */
	ContentDisposables: Map<unknown, () => void>;
}
