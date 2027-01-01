/**
 * # Sky/Test/ServiceReadinessActor.test.ts: bounds, coalescing and typed counters for the Sky readiness actors.
 *
 * @module Test/ServiceReadinessActor
 *
 * ## Contract
 *
 * - `CreateServiceGate` bounds its pending queue (`MaxPending` + `Overflow`),
 *   counts evicted/refused calls as `Dropped`, and exposes typed `Stats()` for
 *   enqueued, coalesced, applied, retained, failed, cancelled, dropped, poll
 *   attempts and pending.
 * - `CreateKeyedRetryQueue` bounds its pending keys (`MaxKeys` + `Overflow`),
 *   keeps the latest value per key, and exposes typed `Stats()` for submitted,
 *   replaced, applied, failed, deleted, dropped, cleared, retries and pending.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Uses the in-test fake event target and fake timers; no real workbench
 *   services or browser timers are exercised.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import {
	CreateKeyedRetryQueue,
	CreateServiceGate,
} from "../Source/Function/Sky/Bridge/ServiceReadiness.js";
import { InstallFakeDOM, InstallFakeServices } from "./FakeBridge.js";

afterEach(() => {
	vi.useRealTimers();

	InstallFakeServices(null);
});

describe("service gate actor bounds and counters", () => {
	it("drops the oldest pending call at capacity and counts it", () => {
		const { Window } = InstallFakeDOM();

		const Services: Record<string, unknown> = {};

		const Gate = CreateServiceGate({
			GetServices: () => Services,

			MaxPending: 2,

			Overflow: "DropOldest",

			Requires: ["Ready"],
		});

		const Order: string[] = [];

		Gate.WhenReady(() => {
			Order.push("one");
		});

		Gate.WhenReady(() => {
			Order.push("two");
		});

		Gate.WhenReady(() => {
			Order.push("three");
		});

		expect(Gate.PendingCount()).toBe(2);

		expect(Gate.Stats()).toMatchObject({
			Body: {
				Applied: 0,
				Coalesced: 0,
				Dropped: 1,
				Enqueued: 3,
				Pending: 2,
			},
		});

		Services["Ready"] = true;

		Window.Dispatch("cel:services-ready");

		expect(Order).toEqual(["two", "three"]);

		expect(Gate.Stats()).toMatchObject({
			Body: {
				Applied: 2,
				Dropped: 1,
				Pending: 0,
			},
		});

		Gate.Dispose();
	});

	it("refuses the newest call at capacity when Overflow is DropNewest", () => {
		const { Window } = InstallFakeDOM();

		const Services: Record<string, unknown> = {};

		const Gate = CreateServiceGate({
			GetServices: () => Services,

			MaxPending: 1,

			Overflow: "DropNewest",

			Requires: ["Ready"],
		});

		const Order: string[] = [];

		Gate.WhenReady(() => {
			Order.push("first");
		});

		Gate.WhenReady(() => {
			Order.push("second");
		});

		expect(Gate.PendingCount()).toBe(1);

		expect(Gate.Stats()).toMatchObject({
			Body: {
				Dropped: 1,
				Enqueued: 1,
				Pending: 1,
			},
		});

		Services["Ready"] = true;

		Window.Dispatch("cel:services-ready");

		expect(Order).toEqual(["first"]);

		Gate.Dispose();
	});

	it("counts keyed coalescing, cancellation, retained applies and failures", () => {
		const { Window } = InstallFakeDOM();

		const Services: Record<string, unknown> = {};

		const Gate = CreateServiceGate({
			GetServices: () => Services,

			Requires: ["Ready"],
		});

		let RetainedCalls = 0;

		// Keyed coalescing keeps the latest call for a key: the older callback
		// below is replaced before it ever runs. The latest callback returns
		// `false`, so it is the one retained for the next drain.
		Gate.WhenReady(() => {
			RetainedCalls += 100;
		}, "k");

		Gate.WhenReady(() => {
			RetainedCalls += 1;

			return false;
		}, "k");

		expect(Gate.PendingCount()).toBe(1);

		expect(Gate.Stats()).toMatchObject({
			Body: {
				Coalesced: 1,
				Enqueued: 1,
				Pending: 1,
			},
		});

		Gate.WhenReady(() => {}, "x");

		Gate.Cancel("x");

		expect(Gate.Stats()).toMatchObject({
			Body: {
				Cancelled: 1,
				Pending: 1,
			},
		});

		Services["Ready"] = true;

		Window.Dispatch("cel:services-ready");

		expect(RetainedCalls).toBe(1);

		Gate.WhenReady(() => {
			throw new Error("rejected");
		});

		Window.Dispatch("cel:services-ready");

		expect(Gate.Stats()).toMatchObject({
			Body: {
				Applied: 0,
				Failed: 1,
				Pending: 1,
				Retained: 2,
			},
		});

		// A ready keyed call runs now and supersedes the older pending call.
		Gate.WhenReady(() => {}, "k");

		expect(Gate.Stats()).toMatchObject({
			Body: {
				Applied: 1,
				Coalesced: 2,
				Pending: 0,
			},
		});

		Gate.Dispose();
	});

	it("counts bounded poll attempts and releases its timer", () => {
		vi.useFakeTimers();

		InstallFakeDOM();

		const Gate = CreateServiceGate({
			GetServices: () => ({}),

			MaxRetries: 2,

			Requires: ["Missing"],

			RetryMs: 50,
		});

		Gate.WhenReady(() => {});

		vi.advanceTimersByTime(1000);

		expect(Gate.Stats()).toMatchObject({
			Body: {
				Pending: 1,
				PollAttempts: 3,
			},
		});

		Gate.Dispose();

		expect(Gate.PendingCount()).toBe(0);

		expect(Gate.Stats()).toMatchObject({
			Body: {
				Cancelled: 1,
				Pending: 0,
			},
		});
	});
});

describe("keyed retry queue actor bounds and counters", () => {
	it("evicts the oldest key, keeps the latest value and counts outcomes", () => {
		vi.useFakeTimers();

		InstallFakeDOM();

		const Resolved = new Set<string>();

		const Queue = CreateKeyedRetryQueue<string>({
			MaxKeys: 2,

			MaxRetries: 3,

			Overflow: "DropOldest",

			RetryMs: 250,

			TryApply: (Key, Value) => {
				if (Key === "bad") throw new Error("boom");

				return Resolved.has(Key) && Value.length > 0;
			},
		});

		Queue.Set("a", "1");

		Queue.Set("b", "1");

		Queue.Set("c", "1");

		expect(Queue.Size()).toBe(2);

		expect(Queue.Stats()).toMatchObject({
			Body: {
				Dropped: 1,
				Pending: 2,
				Replaced: 0,
				Submitted: 3,
			},
		});

		Queue.Set("b", "2");

		expect(Queue.Stats()).toMatchObject({
			Body: {
				Pending: 2,
				Replaced: 1,
			},
		});

		Resolved.add("b");

		Queue.Retry();

		expect(Queue.Size()).toBe(1);

		expect(Queue.Stats()).toMatchObject({
			Body: {
				Applied: 1,
				Pending: 1,
			},
		});

		Queue.Set("bad", "1");

		expect(Queue.Stats()).toMatchObject({
			Body: {
				Dropped: 1,
				Failed: 1,
				Pending: 2,
				Submitted: 4,
			},
		});

		Queue.Delete("bad");

		expect(Queue.Stats()).toMatchObject({
			Body: {
				Deleted: 1,
				Pending: 1,
			},
		});

		Queue.Clear();

		expect(Queue.Stats()).toMatchObject({
			Body: {
				Cleared: 1,
				Pending: 0,
			},
		});

		Queue.Dispose();
	});

	it("refuses a new key at capacity when Overflow is DropNewest", () => {
		vi.useFakeTimers();

		InstallFakeDOM();

		const Queue = CreateKeyedRetryQueue<string>({
			MaxKeys: 1,

			MaxRetries: 1,

			Overflow: "DropNewest",

			RetryMs: 1000,

			TryApply: () => false,
		});

		Queue.Set("a", "1");

		Queue.Set("b", "2");

		expect(Queue.Size()).toBe(1);

		expect(Queue.Stats()).toMatchObject({
			Body: {
				Dropped: 1,
				Pending: 1,
				Replaced: 0,
				Submitted: 1,
			},
		});

		Queue.Dispose();
	});
});
