/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Function/CreateDecorationRuntime.ts: creates the per-install decoration state object.
 *
 * @module Bridge/InstallTasksAndDecorations/Function/CreateDecorationRuntime
 */

import type DecorationRuntime from "../Type/DecorationRuntime.js";

/** Creates the per-install decoration state and ownership flag. */
export default (
	NativeExtensionHostOwnsDecorations: boolean,
): DecorationRuntime => ({
	Batch: [],

	FlushTimer: undefined,

	NativeExtensionHostOwnsDecorations,

	NextID: 1,
});
