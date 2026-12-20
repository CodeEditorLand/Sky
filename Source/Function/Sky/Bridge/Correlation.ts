/**
 * # Element/Sky/Source/Function/Sky/Bridge/Correlation.ts: sender half of IPC cancellation for the Sky tier.
 *
 * @module Bridge/Correlation
 *
 * ## Contract
 *
 * - `CorrelateInvoke(<Base>) -> InvokeLike`: wraps a Tauri `invoke` so every `MountainIPCInvoke` call carries a `correlationId` sibling of `method`/`params`; an existing non-empty string `correlationId` is kept, and any other command passes through untouched.
 * - `NextCorrelationID() -> string`: mints `sky-<salt>-<counter>`, monotonic within the document and salted per document.
 * - `RequestWithCorrelation(<Invoke>, <Method>, <Params>, <Options>?) -> Promise<T>`: sends `MountainIPCInvoke({ method, params, correlationId })` and rejects with `CancelledError` when `Signal`, `Token` or `TimeoutMs` fires; the cancel envelope is sent with `EmitCancel`.
 * - `EmitCancel(<Invoke>, <CorrelationID>, <Reason>) -> void`: fire-and-forget `MountainIPCReceiveMessage` carrying `{ channel: "sky", data: { CorrelationId, Kind: "Cancel", Type: "cancel", Reason } }`.
 * - MUST NOT put `correlationId` inside `params`: handlers read the positional array and must never see it.
 * - MUST send nothing when the caller is already cancelled; the promise rejects with `CancelledError` without a cancel envelope.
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
 * { "method": "search:findInFiles", "params": [ ... ], "correlationId": "sky-1a2b3c4d-17" }
 * ```
 *
 * Cancel args of `MountainIPCReceiveMessage`:
 *
 * ```jsonc
 * { "message": {
 *     "channel": "sky",
 *     "data": { "CorrelationId": "sky-1a2b3c4d-17", "Kind": "Cancel",
 *               "Type": "cancel", "Reason": "aborted" },
 *     "sender": "sky",
 *     "timestamp": 1700000000000
 * } }
 * ```
 *
 * Because: this module mirrors `Wind/Source/Service/Correlation.ts`; Sky consumes Wind's built `Target/`, not its `Source/`, so the two tiers cannot share one file and the wire constants and both envelopes must be changed together.
 */

/** Tauri command that carries a request. */
const REQUEST_COMMAND = "MountainIPCInvoke";

/** Tauri command that carries an envelope, including a cancel. */
const CANCEL_COMMAND = "MountainIPCReceiveMessage";

/** Channel stamped on a cancel envelope - scopes Mountain's tombstone registry. */
const CANCEL_CHANNEL = "sky";

/** Prefix on every id this tier mints. */
const ID_PREFIX = "sky";

/**
 * Tauri invoke signature, generic preserved so `invoke<void>(...)` at the call
 * sites keeps type-checking after the wrapper is applied.
 */
export type InvokeLike = <T = unknown>(
	Command: string,

	Args?: Record<string, unknown>,

	Options?: unknown,
) => Promise<T>;

/**
 * Tauri invoke signature as the bridge modules declare it - no type parameter,
 * so a call site that only forwards `Invoke` type-checks against it.
 */
export type InvokeFn = (
	Command: string,

	Args?: Record<string, unknown>,
) => Promise<unknown>;

/**
 * Structural mirror of VS Code's `CancellationToken`, so this module does not
 * import the workbench to name the type. The search provider receives one.
 */
export type CancellationTokenLike = {

	readonly isCancellationRequested?: boolean;

	onCancellationRequested?: (
		Listener: (Event?: unknown) => void,
	) => { dispose(): void } | undefined;
};

/** Where a caller's abandonment can come from. */
export type Cancellation = {

	readonly Signal?: AbortSignal;

	readonly Token?: CancellationTokenLike;

	readonly TimeoutMs?: number;
};

/** Per-document request counter. */
let _Counter = 0;

/**
 * Per-document salt. A reload resets the counter, and a stale cancel from the
 * previous document could otherwise name a fresh request's id.
 */
const _Salt = ((): string => {
	try {
		const Bytes = new Uint8Array(4);

		crypto.getRandomValues(Bytes);

		return Array.from(Bytes, (B) => B.toString(16).padStart(2, "0")).join(
			"",
		);
	} catch {
		return Math.random().toString(16).slice(2, 10);
	}
})();

/**
 * Mint the next correlation id: monotonic within the document, salted per
 * document. A counter - not a UUID - because Mountain's registry is a set
 * keyed by this string and a monotonic id makes a log line readable.
 */
export function NextCorrelationID(): string {

	_Counter += 1;

	return `${ID_PREFIX}-${_Salt}-${_Counter}`;
}

/** The typed rejection a cancelled request produces. */
export class CancelledError extends Error {

	/** The correlation id of the cancelled request. */
	readonly CorrelationID: string;

	/** Why the request was cancelled (`aborted`, `cancelled`, `timeout`). */
	readonly Reason: string;

	constructor(CorrelationID: string, Reason: string) {
		super(`IPC request ${CorrelationID} cancelled (${Reason})`);

		this.name = "CancelledError";

		this.CorrelationID = CorrelationID;

		this.Reason = Reason;
	}
}

/**
 * Send a `Cancel` envelope for `CorrelationId`.
 *
 * Fire-and-forget on purpose: a cancel must never delay the rejection it
 * accompanies, and a host without the Tauri invoke channel has nothing to
 * cancel.
 */
export function EmitCancel(
	Invoke: InvokeFn,

	CorrelationID: string,

	Reason: string,
): void {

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
}

/**
 * Wrap a Tauri `invoke` so every `MountainIPCInvoke` call carries a correlation
 * id. One wrap covers every bridge module, because `Bridge.ts` hands this same
 * function to all of them as `Invoke`.
 *
 * An id already present in the arguments is left alone: a caller that minted
 * one (to cancel it later) keeps ownership of it. Non-Mountain commands
 * (`RenderDevLog`, `ResolveUIRequest`, ...) pass through untouched.
 */
export function CorrelateInvoke(Base: InvokeLike): InvokeLike {

	return async <T>(
		Command: string,

		Args?: Record<string, unknown>,

		Options?: unknown,
	): Promise<T> => {
		if (Command !== REQUEST_COMMAND) {
			return Base<T>(Command, Args, Options);
		}

		const Existing = Args?.["correlationId"];

		if (typeof Existing === "string" && Existing.length > 0) {
			return Base<T>(Command, Args, Options);
		}

		return Base<T>(
			Command,

			{ ...(Args ?? {}), correlationId: NextCorrelationID() },

			Options,
		);
	};
}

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
export async function RequestWithCorrelation<T>(
	Invoke: InvokeFn,

	Method: string,

	Params: unknown[],

	Options: Cancellation = {},
): Promise<T> {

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
		Pending = Invoke(REQUEST_COMMAND, {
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
}
