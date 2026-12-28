/**
 * # Element/Sky/Source/Function/Sky/Bridge/Correlation.ts: thin router over the sender half of IPC cancellation for the Sky tier.
 *
 * @module Bridge/Correlation
 *
 * ## Contract
 *
 * - `CorrelateInvoke(<Base>) -> InvokeLike` (from
 *   `Correlation/Function/CorrelateInvoke.ts`): wraps a Tauri `invoke` so
 *   every `MountainIPCInvoke` call carries a `correlationID` sibling of
 *   `method`/`params`; an existing non-empty string `correlationID` is kept,
 *   and any other command passes through untouched.
 * - `NextCorrelationID() -> string` (from
 *   `Correlation/Function/NextCorrelationID.ts`): mints `sky-<salt>-<counter>`
 *   through the shared Common `Identity` owner (`CreateCorrelationIDMint`),
 *   monotonic within the document and salted per document.
 * - `RequestWithCorrelation(<Invoke>, <Method>, <Params>, <Options>?) ->
 *   Promise<T>` (from `Correlation/Function/RequestWithCorrelation.ts`): sends
 *   `MountainIPCInvoke({ method, params, correlationID })` and rejects with
 *   `CancelledError` when `Signal`, `Token` or `TimeoutMs` fires; the cancel
 *   envelope is sent with `EmitCancel`.
 * - `EmitCancel(<Invoke>, <CorrelationID>, <Reason>) -> void` (from
 *   `Correlation/Function/EmitCancel.ts`): fire-and-forget
 *   `MountainIPCReceiveMessage` carrying `{ channel: "sky", data: {
 *   CorrelationID, Kind: "Cancel", Type: "cancel", Reason } }` through the
 *   shared Common `EmitCancel` owner.
 * - MUST NOT put `correlationID` inside `params`: handlers read the positional
 *   array and must never see it.
 * - MUST send nothing when the caller is already cancelled; the promise
 *   rejects with `CancelledError` without a cancel envelope.
 *
 * ## Limits
 *
 * - `EmitCancel` is fire-and-forget: a cancel never delays the rejection, and a failed or absent Tauri invoke is ignored.
 * - The returned promise never resolves after a cancel; the losing branch is folded into an outcome value so no rejection is left unhandled.
 * - Cancellation comes only from `Signal`, `Token` or `TimeoutMs`; a caller that abandons a request without one of those leaves it running.
 *
 * ## Examples
 *
 * Request args of `MountainIPCInvoke`:
 *
 * ```jsonc
 * { "method": "search:findInFiles", "params": [ ... ], "correlationID": "sky-1a2b3c4d-17" }
 * ```
 *
 * Cancel args of `MountainIPCReceiveMessage`:
 *
 * ```jsonc
 * { "message": {
 *     "channel": "sky",
 *     "data": { "CorrelationID": "sky-1a2b3c4d-17", "Kind": "Cancel",
 *               "Type": "cancel", "Reason": "aborted" },
 *     "sender": "sky",
 *     "timestamp": 1700000000000
 * } }
 * ```
 *
 * Because: this module mirrors `Wind/Source/Service/Correlation.ts`; Sky consumes Wind's built `Target/`, not its `Source/`, so the two tiers cannot share one file and the wire constants and both envelopes must be changed together.
 */

export type { default as InvokeLike } from "./Correlation/Type/InvokeLike.js";

export type { default as InvokeFn } from "./Correlation/Type/InvokeFn.js";

export type { default as CancellationTokenLike } from "./Correlation/Type/CancellationTokenLike.js";

export type { default as Cancellation } from "./Correlation/Type/Cancellation.js";

export { default as CancelledError } from "@codeeditorland/wind/Target/Service/Correlation/Class/CancelledError.js";

export { default as NextCorrelationID } from "./Correlation/Function/NextCorrelationID.js";

export { default as EmitCancel } from "./Correlation/Function/EmitCancel.js";

export { default as CorrelateInvoke } from "./Correlation/Function/CorrelateInvoke.js";

export { default as RequestWithCorrelation } from "./Correlation/Function/RequestWithCorrelation.js";
