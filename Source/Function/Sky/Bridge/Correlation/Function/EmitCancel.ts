/**
 * # Sky/Source/Function/Sky/Bridge/Correlation/Function/EmitCancel.ts: sends a fire-and-forget `Cancel` envelope on Sky's channel.
 *
 * @module Bridge/Correlation/Function/EmitCancel
 *
 * The shared envelope owner is `Common/TypeScript/Function/EmitCancel.ts`; this
 * file only binds Sky's `sky` channel.
 */

import { EmitCancel as EmitCancelEnvelope } from "@codeeditorland/common/Target/Function/EmitCancel.js";

import type InvokeFn from "../Type/InvokeFn.js";

/** Channel stamped on a cancel envelope - scopes Mountain's tombstone registry. */
const CANCEL_CHANNEL = "sky";

/**
 * Send a `Cancel` envelope for `CorrelationID`.
 *
 * Fire-and-forget on purpose: a cancel must never delay the rejection it
 * accompanies, and a host without the Tauri invoke channel has nothing to
 * cancel.
 */
export default (
	Invoke: InvokeFn,

	CorrelationID: string,

	Reason: string,
): void => EmitCancelEnvelope(Invoke, CANCEL_CHANNEL, CorrelationID, Reason);
