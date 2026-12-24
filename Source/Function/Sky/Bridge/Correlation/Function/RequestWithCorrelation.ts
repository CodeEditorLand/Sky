/**
 * # Sky/Source/Function/Sky/Bridge/Correlation/Function/RequestWithCorrelation.ts: sends one cancellable request under a fresh correlation id.
 *
 * @module Bridge/Correlation/Function/RequestWithCorrelation
 */

import type Cancellation from "../Type/Cancellation.js";

import type InvokeFn from "../Type/InvokeFn.js";

import CancelledError from "../Class/CancelledError.js";

import RequestCommand from "../Value/RequestCommand.js";

import EmitCancel from "./EmitCancel.js";

import NextCorrelationID from "./NextCorrelationID.js";

/** The two settled shapes `RequestWithCorrelation` races. */
type Outcome<T> = { Ok: true; Value: T } | { Ok: false; Error: unknown };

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
export default (async <T>(
	Invoke: InvokeFn,

	Method: string,

	Params: unknown[],

	Options: Cancellation = {},
): Promise<T> => {
	const CorrelationID = NextCorrelationID();

	let Settled = false;

	let Detach: (() => void) | undefined;

	let Timer: ReturnType<typeof setTimeout> | undefined;

	let Fire: ((Reason: string) => void) | undefined;

	let PreCancelled: string | undefined;

	const Abandoned = new Promise<Outcome<T>>((Resolve) => {
		Fire = (Reason: string) => {
			if (Settled) return;

			Settled = true;

			EmitCancel(Invoke, CorrelationID, Reason);

			Resolve({
				Error: new CancelledError(CorrelationID, Reason),
				Ok: false,
			});
		};
	});

	const OnAbort = (): void => Fire?.("aborted");

	if (Options.Signal) {
		const Signal = Options.Signal;

		if (Signal.aborted) {
			PreCancelled = "aborted";
		} else {
			Signal.addEventListener("abort", OnAbort, { once: true });

			Detach = () => Signal.removeEventListener("abort", OnAbort);
		}
	}

	if (PreCancelled === undefined && Options.Token) {
		const Token = Options.Token;

		if (Token.isCancellationRequested) {
			PreCancelled = "cancelled";
		} else if (typeof Token.onCancellationRequested === "function") {
			const Subscription = Token.onCancellationRequested(OnAbort);

			const PreviousDetach = Detach;

			Detach = () => {
				PreviousDetach?.();

				Subscription?.dispose?.();
			};
		}
	}

	if (PreCancelled === undefined) {
		const TimeoutMs = Options.TimeoutMs;

		if (typeof TimeoutMs === "number" && TimeoutMs > 0) {
			Timer = setTimeout(() => Fire?.("timeout"), TimeoutMs);
		}
	}

	// Nothing left the process, so there is nothing to cancel downstream.
	if (PreCancelled !== undefined) {
		Detach?.();

		throw new CancelledError(CorrelationID, PreCancelled);
	}

	let Pending: Promise<Outcome<T>>;

	try {
		// `correlationId` is a sibling of `method`/`params`: Tauri deserialises
		// command arguments by name, so the handler's positional `params` array
		// is untouched and the field is available to the Rust side as a fourth
		// (optional) argument.
		Pending = Invoke(RequestCommand, {
			correlationId: CorrelationID,

			method: Method,

			params: Params,
		}).then(
			(Value) => ({ Ok: true as const, Value: Value as T }),

			(Error: unknown) => ({ Error, Ok: false as const }),
		);
	} catch (Error) {
		Settled = true;

		if (Timer !== undefined) clearTimeout(Timer);

		Detach?.();

		throw Error;
	}

	const SettledOutcome = await Promise.race([Pending, Abandoned]);

	Settled = true;

	if (Timer !== undefined) clearTimeout(Timer);

	Detach?.();

	if (!SettledOutcome.Ok) throw SettledOutcome.Error;

	return SettledOutcome.Value;
});
