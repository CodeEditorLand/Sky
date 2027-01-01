/**
 * # Sky/Test/Progress.test.ts: native progress lifecycle regression tests.
 *
 * @module Test/Progress
 *
 * ## Contract
 *
 * - `replays a native progress update that arrives before the task callback`:
 *   an `Update` issued while `withProgress` has not yet invoked its task is
 *   replayed through the task's `Report` when it attaches.
 * - `settles a native progress dismissed before its task callback runs`:
 *   `Dismiss` before the task callback resolves the real task promise once the
 *   stale callback arrives.
 * - `resolves a native progress task when its cancel callback runs`: the
 *   cancellable cancel path settles the tracked task promise.
 * - `ignores a stale native progress callback after the id is reused`: an old
 *   task callback cannot attach to or report through a newer entry with the
 *   same id.
 * - `ignores a stale native cancel callback after the id is reused`: an old
 *   cancel closure cannot dismiss a newer entry with the same id.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Mocks `__CEL_SERVICES__.Progress.withProgress` and defers the task
 *   callback; no workbench progress service or DOM toast is exercised.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import CreateProgress from "../Source/Function/Sky/Bridge/Progress.js";
import { Flush, InstallFakeServices } from "./FakeBridge.js";

type ReportLike = {
	report(Value: { message?: string; increment?: number }): void;
};

type TaskFunction = (Report: ReportLike) => Promise<void>;

const CreateDeferredProgressService = () => {
	let Task: TaskFunction | undefined;

	let OnDidCancel: (() => void) | undefined;

	const WithProgress = vi.fn(
		(
			_Options: unknown,

			TaskFunction: TaskFunction,

			CancelFn?: () => void,
		) => {
			Task = TaskFunction;

			OnDidCancel = CancelFn;

			return Promise.resolve();
		},
	);

	InstallFakeServices({ Progress: { withProgress: WithProgress } });

	return {
		OnDidCancel: () => OnDidCancel,

		Task: () => Task,

		WithProgress,
	};
};

afterEach(() => {
	InstallFakeServices(null);

	vi.restoreAllMocks();
});

describe("Sky native progress helper", () => {
	it("replays a native progress update that arrives before the task callback", async () => {
		const { Task, WithProgress } = CreateDeferredProgressService();

		const Progress = CreateProgress();

		Progress.Show("p-early", "Early update", false);

		expect(WithProgress).toHaveBeenCalledTimes(1);

		expect(WithProgress.mock.calls[0]?.[0]).toEqual({
			cancellable: false,

			location: 15,

			title: "Early update",
		});

		Progress.Update("p-early", "before task", 40);

		const Report = { report: vi.fn() };

		let Settled = false;

		void Task()!(Report).then(() => {
			Settled = true;
		});

		expect(Report.report).toHaveBeenCalledWith({
			increment: 40,

			message: "before task",
		});

		Progress.Dismiss("p-early");

		await Flush();

		expect(Settled).toBe(true);
	});

	it("settles a native progress dismissed before its task callback runs", async () => {
		const { Task } = CreateDeferredProgressService();

		const Progress = CreateProgress();

		Progress.Show("p-dismiss", "Dismiss early", false);

		Progress.Dismiss("p-dismiss");

		const Report = { report: vi.fn() };

		let Settled = false;

		void Task()!(Report).then(() => {
			Settled = true;
		});

		await Flush();

		expect(Settled).toBe(true);

		expect(Report.report).not.toHaveBeenCalled();
	});

	it("resolves a native progress task when its cancel callback runs", async () => {
		const { OnDidCancel, Task } = CreateDeferredProgressService();

		CreateProgress().Show("p-cancel", "Cancel me", true);

		let Settled = false;

		void Task()!({ report: vi.fn() }).then(() => {
			Settled = true;
		});

		expect(Settled).toBe(false);

		OnDidCancel()?.();

		await Flush();

		expect(Settled).toBe(true);
	});

	it("ignores a stale native progress callback after the id is reused", async () => {
		const { Task } = CreateDeferredProgressService();

		const Progress = CreateProgress();

		Progress.Show("p-reuse", "First", false);

		const FirstTask = Task()!;

		Progress.Dismiss("p-reuse");

		Progress.Show("p-reuse", "Second", false);

		const SecondTask = Task()!;

		const FirstReport = { report: vi.fn() };

		const SecondReport = { report: vi.fn() };

		let FirstSettled = false;

		let SecondSettled = false;

		void FirstTask(FirstReport).then(() => {
			FirstSettled = true;
		});

		await Flush();

		expect(FirstSettled).toBe(true);

		Progress.Update("p-reuse", "second", 75);

		void SecondTask(SecondReport).then(() => {
			SecondSettled = true;
		});

		expect(FirstReport.report).not.toHaveBeenCalled();

		expect(SecondReport.report).toHaveBeenCalledWith({
			increment: 75,

			message: "second",
		});

		Progress.Dismiss("p-reuse");

		await Flush();

		expect(SecondSettled).toBe(true);
	});

	it("ignores a stale native cancel callback after the id is reused", async () => {
		const { OnDidCancel, Task } = CreateDeferredProgressService();

		const Progress = CreateProgress();

		Progress.Show("p-cancel-reuse", "First", true);

		const FirstCancel = OnDidCancel()!;

		Progress.Dismiss("p-cancel-reuse");

		Progress.Show("p-cancel-reuse", "Second", true);

		const SecondTask = Task()!;

		const SecondReport = { report: vi.fn() };

		let SecondSettled = false;

		void SecondTask(SecondReport).then(() => {
			SecondSettled = true;
		});

		FirstCancel();

		await Flush();

		expect(SecondSettled).toBe(false);

		Progress.Update("p-cancel-reuse", "still active", 60);

		expect(SecondReport.report).toHaveBeenCalledWith({
			increment: 60,

			message: "still active",
		});

		OnDidCancel()?.();

		await Flush();

		expect(SecondSettled).toBe(true);
	});
});
