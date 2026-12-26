/**
 * # Sky/Source/Function/Sky/Bridge/Correlation/Function/EmitCancel.ts: sends a fire-and-forget `Cancel` envelope.
 *
 * @module Bridge/Correlation/Function/EmitCancel
 */

import type InvokeFn from "../Type/InvokeFn.js";

/** Tauri command that carries an envelope, including a cancel. */
const CANCEL_COMMAND = "MountainIPCReceiveMessage";

/** Channel stamped on a cancel envelope - scopes Mountain's tombstone registry. */
const CANCEL_CHANNEL = "sky";

/**
 * Send a `Cancel` envelope for `CorrelationId`.
 *
 * Fire-and-forget on purpose: a cancel must never delay the rejection it
 * accompanies, and a host without the Tauri invoke channel has nothing to
 * cancel.
 */
export default (
	Invoke: InvokeFn,

	CorrelationID: string,

	Reason: string,
): void => {

	try {
		void Invoke(CANCEL_COMMAND, {
			message: {
				channel: CANCEL_CHANNEL,

				data: {
					CorrelationId: CorrelationID,

					Kind: "Cancel",

					Reason,

					Type: "cancel",
				},

				sender: CANCEL_CHANNEL,

				timestamp: Date.now(),
			},
		}).catch(() => {});
	} catch {}
};
