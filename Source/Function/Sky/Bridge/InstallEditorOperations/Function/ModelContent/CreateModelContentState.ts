/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/ModelContent/CreateModelContentState.ts: creates the per-attach model-content accumulator state shared by the model-content leaves.
 *
 * @module Bridge/InstallEditorOperations/Function/ModelContent/CreateModelContentState
 */

import type { Debounce } from "@codeeditorland/common/Target/Function/Clock.js";

import type ModelContentState from "../../Type/ModelContentState.js";

/** Creates the per-attach model-content accumulator state. */
export default (): ModelContentState => ({
	ContentDisposables: new Map<unknown, () => void>(),

	ForceFull: new Set<string>(),

	LastFlushedVersion: new Map<string, number>(),

	PendingBatches: new Map<
		string,
		Array<{ changes: any[]; version: number }>
	>(),

	PendingChanges: new Map<string, Debounce<[]>>(),
});
