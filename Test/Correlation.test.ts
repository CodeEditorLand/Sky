/**
 * # Sky/Test/Correlation.test.ts: cancellable bridge requests emit the Cancel envelope.
 *
 * @module Test/Correlation
 *
 * ## Contract
 *
 * - `RequestWithCorrelation` stamps a fresh `correlationID` sibling on the
 *   `MountainIPCInvoke` args and leaves `params` untouched.
 * - A workbench `CancellationToken` firing rejects with `CancelledError` and
 *   sends `MountainIPCReceiveMessage` with `{ channel: "sky", data: { Kind:
 *   "Cancel", CorrelationID, Reason } }` naming the same correlation id.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Pure sender test with a fake invoke; no Tauri/Mountain transport is
 *   exercised here.
 */

import CancelledError from "@codeeditorland/wind/Target/Service/Correlation/Class/CancelledError.js";

import { describe, expect, it } from "vitest";

import RequestWithCorrelation from "../Source/Function/Sky/Bridge/Correlation/Function/RequestWithCorrelation.js";

describe("Sky cancellable bridge requests", () => {
	it("emits a Cancel envelope for the minted correlation id when the token fires", async () => {
		const Calls: Array<{
			Args?: Record<string, unknown>;

			Command: string;
		}> = [];

		let Listener: (() => void) | undefined;

		const Invoke = async (
			Command: string,

			Args?: Record<string, unknown>,
		): Promise<unknown> => {
			Calls.push({ Args, Command });

			if (Command === "MountainIPCInvoke") {
				return new Promise<never>(() => {});
			}

			return undefined;
		};

		const Token = {
			isCancellationRequested: false,

			onCancellationRequested: (Handler: () => void) => {
				Listener = Handler;

				return { dispose: () => {} };
			},
		};

		const Pending = RequestWithCorrelation(
			Invoke,

			"cocoon:request",

			["test.startContinuousRun", { requests: [] }],

			{ Token },
		);

		// Let the request reach the fake invoke before cancelling.
		await Promise.resolve();

		Token.isCancellationRequested = true;

		Listener?.();

		const Failure = await Pending.catch((Error: unknown) => Error);

		expect(Failure).toBeInstanceOf(CancelledError);

		expect((Failure as CancelledError).Reason).toBe("aborted");

		const Request = Calls.find(
			(Call) => Call.Command === "MountainIPCInvoke",
		);

		const Cancel = Calls.find(
			(Call) => Call.Command === "MountainIPCReceiveMessage",
		);

		expect(Request).toBeDefined();

		expect(Cancel).toBeDefined();

		expect(Request?.Args?.method).toBe("cocoon:request");

		expect(Request?.Args?.params).toEqual([
			"test.startContinuousRun",

			{ requests: [] },
		]);

		const CorrelationID = Request?.Args?.correlationID;

		expect(typeof CorrelationID).toBe("string");

		const Message = (Cancel?.Args as any)?.message;

		expect(Message?.channel).toBe("sky");

		expect(Message?.data?.Kind).toBe("Cancel");

		expect(Message?.data?.CorrelationID).toBe(CorrelationID);
	});
});
