/**
 * # Sky/Test/ServiceReadiness.test.ts: behavior tests for the shared Sky readiness gate, wait and keyed retry queue.
 *
 * @module Test/ServiceReadiness
 *
 * ## Contract
 *
 * - `CreateServiceGate` runs applies immediately when ready, queues them FIFO otherwise, keeps only the latest apply per key, drains on `cel:services-ready` / `cel:workbench-ready`, creates no timer unless the legacy fallback is explicitly requested, and releases listeners/queue on `Dispose`.
 * - Reordered and duplicate readiness events are deterministic: an early `cel:workbench-ready` never drains work before `__CEL_SERVICES__` satisfies the predicate, a later event drains it exactly once, and late events after `Dispose` are ignored.
 * - `WaitForServices` resolves on the first defined value, ignores duplicate/reordered events, removes its listeners, resolves `undefined` on timeout or `AbortSignal`, and cleans up both.
 * - `CreateKeyedRetryQueue` keeps the latest value per key and drops entries whose `TryApply` succeeds.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Uses fake timers and the in-test event-target fake; no real workbench services are exercised.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import {
	CreateKeyedRetryQueue,
	CreateServiceGate,
	OnServicesReady,
	WaitForServices,
} from "../Source/Function/Sky/Bridge/ServiceReadiness.js";

import {
	ReadDiagnostic,
	ResetDiagnostic,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { InstallFakeDOM, InstallFakeServices } from "./FakeBridge.js";

afterEach(() => {
	vi.useRealTimers();

	InstallFakeServices(null);
});

describe("shared service gate", () => {
	it("queues FIFO until the required service exists, then runs immediately", () => {
		const { Window } = InstallFakeDOM();

		const Services: Record<string, unknown> = {};

		const Gate = CreateServiceGate({
			GetServices: () => Services,

			Requires: ["Commands"],
		});

		const Order: string[] = [];

		Gate.WhenReady(() => {
			Order.push("first");
		});

		Gate.WhenReady(() => {
			Order.push("second");
		});

		expect(Order).toEqual([]);

		expect(Gate.PendingCount()).toBe(2);

		Services["Commands"] = { executeCommand: vi.fn() };

		Window.Dispatch("cel:services-ready");

		expect(Order).toEqual(["first", "second"]);

		expect(Gate.PendingCount()).toBe(0);

		Gate.WhenReady(() => {
			Order.push("third");
		});

		expect(Order).toEqual(["first", "second", "third"]);

		Gate.Dispose();
	});

	it("keeps the latest apply per key in first-seen order and cancels removed keys", () => {
		const { Window } = InstallFakeDOM();

		const Services: Record<string, unknown> = {};

		const Gate = CreateServiceGate({
			GetServices: () => Services,

			Requires: ["Statusbar"],
		});

		const Applied: string[] = [];

		Gate.WhenReady(() => {
			Applied.push("a1");
		}, "a");

		Gate.WhenReady(() => {
			Applied.push("b1");
		}, "b");

		Gate.WhenReady(() => {
			Applied.push("a2");
		}, "a");

		Gate.Cancel("b");

		Services["Statusbar"] = {};

		Window.Dispatch("cel:workbench-ready");

		expect(Applied).toEqual(["a2"]);

		expect(Gate.PendingCount()).toBe(0);

		Gate.Dispose();
	});

	it("polls on a bounded timer and stops after the retry budget", () => {
		vi.useFakeTimers();

		InstallFakeDOM();

		const Services: Record<string, unknown> = {};

		const Gate = CreateServiceGate({
			GetServices: () => Services,

			MaxRetries: 2,

			Requires: ["Output"],

			RetryMs: 50,
		});

		const Apply = vi.fn();

		Gate.WhenReady(Apply);

		vi.advanceTimersByTime(49);

		expect(Apply).not.toHaveBeenCalled();

		Services["Output"] = {};

		vi.advanceTimersByTime(1);

		expect(Apply).toHaveBeenCalledTimes(1);

		expect(Gate.PendingCount()).toBe(0);

		Gate.Dispose();

		const Never = CreateServiceGate({
			GetServices: () => Services,

			MaxRetries: 2,

			Requires: ["Missing"],

			RetryMs: 50,
		});

		Never.WhenReady(Apply);

		vi.advanceTimersByTime(1000);

		expect(Apply).toHaveBeenCalledTimes(1);

		expect(Never.PendingCount()).toBe(1);

		Never.Dispose();

		expect(Never.PendingCount()).toBe(0);
	});

	it("retains an apply that returns false and drops one that throws", () => {
		const { Window } = InstallFakeDOM();

		const Services: Record<string, unknown> = { Ready: true };

		const Gate = CreateServiceGate({
			GetServices: () => Services,

			Requires: ["Ready"],
		});

		let Attempts = 0;

		Gate.WhenReady(() => {
			Attempts += 1;

			return false;
		});

		expect(Attempts).toBe(1);

		expect(Gate.PendingCount()).toBe(1);

		Window.Dispatch("cel:services-ready");

		expect(Attempts).toBe(2);

		expect(Gate.PendingCount()).toBe(1);

		Gate.WhenReady(() => {
			throw new Error("rejected");
		});

		Window.Dispatch("cel:services-ready");

		expect(Gate.PendingCount()).toBe(1);

		Gate.Dispose();
	});
});

describe("shared service wait", () => {
	it("resolves on the ready event and removes its listeners", async () => {
		vi.useFakeTimers();

		const { Window } = InstallFakeDOM();

		const Services: Record<string, unknown> = {};

		const Pending = WaitForServices({
			GetServices: () => Services,

			Resolve: (Bag: any) => (Bag?.Theme ? Bag.Theme : undefined),

			TimeoutMs: 1000,
		});

		Services["Theme"] = { name: "dark" };

		Window.Dispatch("cel:services-ready");

		expect(await Pending).toEqual({ name: "dark" });

		expect(Window.Listeners.has("cel:services-ready")).toBe(false);

		expect(Window.Listeners.has("cel:workbench-ready")).toBe(false);
	});

	it("resolves undefined after the timeout and releases its listeners", async () => {
		vi.useFakeTimers();

		const { Window } = InstallFakeDOM();

		const Pending = WaitForServices({
			GetServices: () => ({}),

			Resolve: () => undefined,

			TimeoutMs: 100,
		});

		vi.advanceTimersByTime(100);

		expect(await Pending).toBeUndefined();

		expect(Window.Listeners.has("cel:services-ready")).toBe(false);

		expect(Window.Listeners.has("cel:workbench-ready")).toBe(false);
	});
});

describe("shared keyed retry queue", () => {
	it("retries the latest value per key and drops entries whose TryApply succeeds", () => {
		vi.useFakeTimers();

		const { Window } = InstallFakeDOM();

		const Seen: string[] = [];

		const Resolved = new Set<string>();

		const Queue = CreateKeyedRetryQueue<string>({
			Events: ["cel:services-ready"],

			MaxRetries: 3,

			RetryMs: 250,

			TryApply: (Key, Value) => {
				Seen.push(`${Key}:${Value}`);

				return Resolved.has(Key);
			},
		});

		Queue.Set("v", "1");

		expect(Queue.Size()).toBe(1);

		Queue.Set("v", "2");

		expect(Queue.Size()).toBe(1);

		Resolved.add("v");

		Window.Dispatch("cel:services-ready");

		expect(Queue.Size()).toBe(0);

		expect(Seen).toContain("v:2");

		Queue.Dispose();
	});
});

describe("shared ready-event subscription", () => {
	it("runs once by default and removes both ready listeners after the first event", () => {
		const { Window } = InstallFakeDOM();

		const Callback = vi.fn();

		OnServicesReady(Callback);

		Window.Dispatch("cel:services-ready");

		Window.Dispatch("cel:workbench-ready");

		expect(Callback).toHaveBeenCalledTimes(1);

		expect(Window.Listeners.has("cel:services-ready")).toBe(false);

		expect(Window.Listeners.has("cel:workbench-ready")).toBe(false);
	});

	it("records a throwing readiness callback instead of swallowing it", () => {
		ResetDiagnostic();

		const { Window } = InstallFakeDOM();

		OnServicesReady(
			() => {
				throw new Error("readiness listener failed");
			},
			{ Once: false },
		);

		Window.Dispatch("cel:services-ready");

		const Snapshot = ReadDiagnostic("sky.bridge.handler-failed");

		expect(Snapshot.Counters["sky.bridge.handler-failed"]).toBe(1);

		expect(Snapshot.Recent[0]?.Fields.Source).toBe(
			"ServiceReadiness.ts:OnServicesReady.Callback",
		);

		ResetDiagnostic();
	});

	it("records a failing GetServices read and leaves the gate pending", () => {
		ResetDiagnostic();

		InstallFakeDOM();

		const Gate = CreateServiceGate({
			GetServices: () => {
				throw new Error("services bag unavailable");
			},

			Requires: ["Commands"],
		});

		const Applied = vi.fn();

		Gate.WhenReady(Applied);

		expect(Applied).not.toHaveBeenCalled();

		const Snapshot = ReadDiagnostic("sky.bridge.service-call-failed");

		expect(
			Snapshot.Counters["sky.bridge.service-call-failed"],
		).toBeGreaterThanOrEqual(1);

		expect(Snapshot.Recent[0]?.Fields.Source).toBe(
			"ServiceReadiness.ts:CreateServiceGate.GetServices",
		);

		Gate.Dispose();

		ResetDiagnostic();
	});
});

describe("deterministic readiness ordering", () => {
	it("drains SCM-like queued payloads once when services-ready arrives after an early workbench-ready", () => {
		const { Window } = InstallFakeDOM();

		const Services: Record<string, unknown> = {};

		const Applied: string[] = [];

		const Gate = CreateServiceGate({
			GetServices: () => Services,

			Ready: (Bag: any) =>
				!!(Bag && Bag.SCM && Bag.URI && Bag.Emitter),
		});

		Gate.WhenReady(() => {
			Applied.push("register:scm0");
		});

		Gate.WhenReady(() => {
			Applied.push("registerGroup:scm0");
		});

		// Reordered: workbench-ready fires before the workbench accessor has
		// published the SCM services; nothing may be applied or lost.
		Window.Dispatch("cel:workbench-ready");

		expect(Applied).toEqual([]);

		expect(Gate.PendingCount()).toBe(2);

		Services["SCM"] = {};

		Services["URI"] = {};

		// Still incomplete: no Emitter yet, so the duplicate event is a no-op.
		Window.Dispatch("cel:workbench-ready");

		expect(Applied).toEqual([]);

		Services["Emitter"] = {};

		Window.Dispatch("cel:services-ready");

		expect(Applied).toEqual(["register:scm0", "registerGroup:scm0"]);

		expect(Gate.PendingCount()).toBe(0);

		// Duplicate and late events after the drain must not re-apply payloads.
		Window.Dispatch("cel:services-ready");

		Window.Dispatch("cel:workbench-ready");

		expect(Applied).toEqual(["register:scm0", "registerGroup:scm0"]);

		Gate.Dispose();
	});

	it("ignores late events after Dispose and never double-applies a retained call on duplicate events", () => {
		const { Window } = InstallFakeDOM();

		const Services: Record<string, unknown> = {};

		const Applied: string[] = [];

		const Gate = CreateServiceGate({
			GetServices: () => Services,

			Requires: ["Commands"],
		});

		Gate.WhenReady(() => {
			Applied.push("queued");
		});

		Services["Commands"] = {};

		Window.Dispatch("cel:services-ready");

		Window.Dispatch("cel:services-ready");

		expect(Applied).toEqual(["queued"]);

		Gate.WhenReady(() => {
			Applied.push("disposed");
		}, "pending-key");

		// The keyed call is applied immediately (ready); now test a queued one
		// that is still pending when Dispose runs.
		expect(Applied).toEqual(["queued", "disposed"]);

		const Never = CreateServiceGate({
			GetServices: () => ({}),

			Requires: ["Missing"],
		});

		Never.WhenReady(() => {
			Applied.push("late");
		});

		Never.Dispose();

		Window.Dispatch("cel:services-ready");

		expect(Applied).toEqual(["queued", "disposed"]);

		expect(Never.PendingCount()).toBe(0);

		expect(Window.Listeners.has("cel:services-ready")).toBe(false);

		expect(Window.Listeners.has("cel:workbench-ready")).toBe(false);
	});

	it("WaitForServices ignores duplicate/reordered events and settles undefined on abort", async () => {
		vi.useFakeTimers();

		const { Window } = InstallFakeDOM();

		const Services: Record<string, unknown> = {};

		let Settled = false;

		const Pending = WaitForServices({
			GetServices: () => Services,

			Resolve: (Bag: any) => (Bag?.Theme ? Bag.Theme : undefined),

			TimeoutMs: 1000,
		});

		void Pending.then(() => {
			Settled = true;
		});

		Window.Dispatch("cel:workbench-ready");

		Window.Dispatch("cel:workbench-ready");

		await Promise.resolve();

		expect(Settled).toBe(false);

		expect(Window.Listeners.has("cel:services-ready")).toBe(true);

		Services["Theme"] = { name: "dark" };

		Window.Dispatch("cel:services-ready");

		Window.Dispatch("cel:services-ready");

		expect(await Pending).toEqual({ name: "dark" });

		expect(Window.Listeners.has("cel:services-ready")).toBe(false);

		expect(Window.Listeners.has("cel:workbench-ready")).toBe(false);

		const Controller = new AbortController();

		const Aborted = WaitForServices({
			GetServices: () => ({}),

			Resolve: () => undefined,

			TimeoutMs: 1000,

			Signal: Controller.signal,
		});

		Controller.abort();

		expect(await Aborted).toBeUndefined();

		expect(Window.Listeners.has("cel:services-ready")).toBe(false);

		expect(Window.Listeners.has("cel:workbench-ready")).toBe(false);

		expect(vi.getTimerCount()).toBe(0);
	});
});
