/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Type/DecorationRuntime.ts: per-install decoration state shared by the decomposed decoration leaves
 *
 * @module Bridge/InstallTasksAndDecorations/Type/DecorationRuntime
 */

import type { Timer } from "@codeeditorland/common/Target/Function/Clock.js";

import type PendingDecoration from "./PendingDecoration.js";

/** Per-install decoration state shared by the decomposed task and decoration leaves. */
export default interface DecorationRuntime {
	/** Whether stock `MainThreadDecorations` owns decoration registration. */
	NativeExtensionHostOwnsDecorations: boolean;

	/** Pending file decoration requests awaiting one flush. */
	Batch: PendingDecoration[];

	/** Next request id handed to `decorations.provide`. */
	NextID: number;

	/** Scheduled flush timer for the current batch. */
	FlushTimer: Timer | undefined;
}
