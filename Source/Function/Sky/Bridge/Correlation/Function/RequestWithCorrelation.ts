/**
 * # Sky/Source/Function/Sky/Bridge/Correlation/Function/RequestWithCorrelation.ts: sends one cancellable request under a fresh correlation id.
 *
 * @module Bridge/Correlation/Function/RequestWithCorrelation
 */

import type Cancellation from "../Type/Cancellation.js";

import type InvokeFn from "../Type/InvokeFn.js";

import RequestCommand from "../Value/RequestCommand.js";

import EmitCancel from "./EmitCancel.js";

import NextCorrelationID from "./NextCorrelationID.js";

import RequestWithCancellation from "@codeeditorland/wind/Target/Service/Correlation/Function/RequestWithCancellation.js";

/**
 * Send one request under a fresh correlation id, and cancel it if the caller
 * walks away.
 *
 * - `Signal` (AbortSignal) and `Token` (VS Code-style cancellation token) are
 *   both watched; whichever fires first wins.
 * - `TimeoutMs` takes the same path, so a hung Mountain handler cancels
 *   instead of leaving the caller pending forever.
 * - A caller that is ALREADY cancelled sends nothing: there is no in-flight
 *   request for Mountain to stop, so the promise rejects without a cancel
 *   envelope.
 * - The returned promise never resolves after a cancel - the losing branch is
 *   folded into an outcome value, so no rejection is left unhandled.
 */
export default async <T>(
	Invoke: InvokeFn,

	Method: string,

	Params: unknown[],

	Options: Cancellation = {},
): Promise<T> => {

	const CorrelationID = NextCorrelationID();

	return RequestWithCancellation<T>(
		CorrelationID,

		Options,

		() =>
			// `correlationID` is a sibling of `method`/`params`: Tauri deserialises
			// command arguments by name, so the handler's positional `params` array
			// is untouched and the field is available to the Rust side as a fourth
			// (optional) argument.
			Invoke(RequestCommand, {
				correlationID: CorrelationID,

				method: Method,

				params: Params,
			}) as Promise<T>,

		(Reason: string) => EmitCancel(Invoke, CorrelationID, Reason),
	);
};
