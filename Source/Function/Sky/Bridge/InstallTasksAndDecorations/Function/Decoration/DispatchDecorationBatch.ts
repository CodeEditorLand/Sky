/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Function/Decoration/DispatchDecorationBatch.ts: relays each batched decoration entry or the bare payload.
 *
 * @module Bridge/InstallTasksAndDecorations/Function/Decoration/DispatchDecorationBatch
 */

import { Relay } from "../../../Relay.js";

/** Relay each entry of a `{ batch }` payload separately, or the payload itself. */
const DispatchDecorationBatch = (
	DOMEvent: string,

	Payload: { batch?: unknown[] } | unknown,
): void => {
	const Maybe = (Payload as { batch?: unknown[] } | undefined)?.batch;

	if (Array.isArray(Maybe)) {
		for (const Entry of Maybe) {
			Relay(DOMEvent, Entry);
		}
	} else {
		Relay(DOMEvent, Payload);
	}
};

export default DispatchDecorationBatch;
