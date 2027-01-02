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
	NativeExtensionHostOwnsDecorations,

	Batch: [],

	NextID: 1,

	FlushTimer: undefined,
});
