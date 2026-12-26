/**
 * # Sky/Source/Function/Sky/Bridge/Correlation/Type/Cancellation.ts: where a caller's abandonment can come from.
 *
 * @module Bridge/Correlation/Type/Cancellation
 */

import type CancellationTokenLike from "./CancellationTokenLike.js";

/** Where a caller's abandonment can come from. */
type Cancellation = {

	readonly Signal?: AbortSignal;

	readonly Token?: CancellationTokenLike;

	readonly TimeoutMs?: number;
};

export type { Cancellation as default };
