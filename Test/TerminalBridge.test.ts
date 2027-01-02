/**
 * # Sky/Test/TerminalBridge.test.ts: behavior tests for the progress/terminal bridge installer.
 *
 * @module Test/TerminalBridge
 *
 * ## Contract
 *
 * - `InstallProgressTerminalWorkSpace` registers the progress channels, the
 *   terminal channels (`show`, `hide`, `resize`, `create`, `data`, `exit`,
 *   `property-changed`) and `sky://workspaces/changed`.
 * - `ProgressBegin`/`ProgressStart` call `ShowProgress(id, title, cancellable)`,
 *   `ProgressUpdate`/`ProgressReport` call `UpdateProgress(id, message,
 *   increment)` and `ProgressComplete`/`ProgressEnd` call `DismissProgress(id)`.
 * - A cancellable progress opens `IProgressService.withProgress({ cancellable:
 *   true, location: 15, title })`, reports updates through the task's
 *   `report()`, resolves on end, and forwards a cancel click as
 *   `cocoon:notify` `progress.cancel` `{ handle }`.
 * - A cancellable update that arrives before the task callback runs is
 *   replayed when the task attaches its `Report`; cancelling resolves the
 *   tracked task promise; stale task/cancel callbacks for a reused id are
 *   ignored.
 * - `TerminalShow`/`TerminalHide` run `workbench.action.terminal.focus` /
 *   `workbench.action.closePanel`; `TerminalPropertyChanged` relays
 *   `cel:terminal:property-changed`.
 * - The bundled Mountain shell-integration scripts carry the trusted OSC 633
 *   command/cwd markers and `VSCODE_NONCE` (asset contract; the Rust
 *   TerminalProvider/profile behaviour is owned and tested by Mountain).
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - The fake workbench provides only the progress service and command service;
 *   the custom-PTY/terminal-instance paths need the workbench terminal service.
 *   Rust-side terminal provider phases/default profile/suppression are Mountain
 *   owner tests, not read from Sky source scans.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it, vi } from "vitest";

import InstallProgressTerminalWorkSpace from "../Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace.js";
import {
	CreateFakeBridge,
	Flush,
	InstallFakeDOM,
	InstallFakeServices,
	InstallFakeTauri,
} from "./FakeBridge.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(LandRoot, Relative), "utf8");

const Global = globalThis as unknown as {
	__LAND_EXTHOST_NATIVE_RPC__?: unknown;
};

const OriginalNativeRPC = Global.__LAND_EXTHOST_NATIVE_RPC__;

afterEach(() => {
	if (OriginalNativeRPC === undefined) {
		delete Global.__LAND_EXTHOST_NATIVE_RPC__;
	} else {
		Global.__LAND_EXTHOST_NATIVE_RPC__ = OriginalNativeRPC;
	}
});

const BuildInstall = async (ExtraServices: Record<string, unknown> = {}) => {
	const { Dispatched } = InstallFakeDOM();

	const { Calls } = InstallFakeTauri();

	let Task: ((Report: any) => Promise<void>) | undefined;

	let OnDidCancel: (() => void) | undefined;

	const Progress = {
		withProgress: vi.fn(
			(
				Options: any,

				TaskFn: (Report: any) => Promise<void>,

				CancelFn: () => void,
			) => {
				Task = TaskFn;

				OnDidCancel = CancelFn;

				return Promise.resolve();
			},
		),
	};

	InstallFakeServices({ Progress, ...ExtraServices });

	const Workbench = {
		commands: { executeCommand: vi.fn(async () => true) },

		env: { openUri: vi.fn(async () => true) },
	};

	const Bridge = CreateFakeBridge();

	const ShowProgress = vi.fn();

	const UpdateProgress = vi.fn();

	const DismissProgress = vi.fn();

	await InstallProgressTerminalWorkSpace({
		DismissProgress,

		GetWorkbench: () => Workbench as any,

		Register: Bridge.Register,

		ShowProgress,

		UpdateProgress,
	});

	return {
		Bridge,

		Calls,

		DismissProgress,

		Dispatched,

		OnDidCancel: () => OnDidCancel,

		Progress,

		ShowProgress,

		Task: () => Task,

		UpdateProgress,

		Workbench,
	};
};

describe("progress/terminal bridge behavior", () => {
	it("registers the progress and terminal channels and forwards progress lifecycle", async () => {
		const {
			Bridge,
			DismissProgress,
			ShowProgress,
			UpdateProgress,
			Workbench,
		} = await BuildInstall();

		for (const Channel of [
			"sky://progress/start",

			"sky://progress/begin",

			"sky://progress/update",

			"sky://progress/report",

			"sky://progress/complete",

			"sky://progress/end",

			"sky://notification/progress-begin",

			"sky://notification/progress-update",

			"sky://notification/progress-end",

			"sky://terminal/show",

			"sky://terminal/hide",

			"sky://terminal/resize",

			"sky://terminal/create",

			"sky://terminal/data",

			"sky://terminal/exit",

			"sky://terminal/property-changed",
		]) {
			expect(Bridge.Channels.has(Channel), Channel).toBe(true);
		}

		await Bridge.Emit("sky://progress/begin", {
			cancellable: false,

			id: "p1",

			title: "Loading",
		});

		expect(ShowProgress).toHaveBeenCalledWith("p1", "Loading", false);

		await Bridge.Emit("sky://progress/update", {
			id: "p1",

			increment: 50,

			message: "half",
		});

		expect(UpdateProgress).toHaveBeenCalledWith("p1", "half", 50);

		await Bridge.Emit("sky://progress/end", { id: "p1" });

		expect(DismissProgress).toHaveBeenCalledWith("p1");

		await Bridge.Emit("sky://terminal/show", {});

		expect(Workbench.commands.executeCommand).toHaveBeenCalledWith(
			"workbench.action.terminal.focus",
		);

		await Bridge.Emit("sky://terminal/hide", {});

		expect(Workbench.commands.executeCommand).toHaveBeenCalledWith(
			"workbench.action.closePanel",
		);
	});

	it("reports cancellable progress and forwards a cancel click", async () => {
		const {
			Bridge,
			Calls,
			DismissProgress,
			OnDidCancel,
			Progress,
			Task,
			UpdateProgress,
		} = await BuildInstall();

		await Bridge.Emit("sky://progress/begin", {
			cancellable: true,

			id: "p2",

			title: "Job",
		});

		expect(Progress.withProgress).toHaveBeenCalledTimes(1);

		const [Options] = Progress.withProgress.mock.calls[0]!;

		expect(Options).toEqual({
			cancellable: true,

			location: 15,

			title: "Job",
		});

		const Report = { report: vi.fn() };

		void Task()!(Report);

		await Bridge.Emit("sky://progress/update", {
			id: "p2",

			increment: 10,

			message: "step",
		});

		expect(Report.report).toHaveBeenCalledWith({
			increment: 10,

			message: "step",
		});

		expect(UpdateProgress).not.toHaveBeenCalled();

		await Bridge.Emit("sky://progress/complete", { id: "p2" });

		expect(DismissProgress).not.toHaveBeenCalled();

		await Bridge.Emit("sky://progress/begin", {
			cancellable: true,

			id: "p3",

			title: "Cancel me",
		});

		OnDidCancel()?.();

		await Flush();

		expect(
			Calls.some(
				(Call) =>
					Call.Command === "MountainIPCInvoke" &&
					Call.Args?.method === "cocoon:notify" &&
					Call.Args.params?.[0] === "progress.cancel" &&
					Call.Args.params?.[1]?.handle === "p3",
			),
		).toBe(true);
	});

	it("replays a cancellable progress update that arrives before the task callback", async () => {
		const { Bridge, Task, UpdateProgress } = await BuildInstall();

		await Bridge.Emit("sky://progress/begin", {
			cancellable: true,

			id: "p-early",

			title: "Early update",
		});

		await Bridge.Emit("sky://progress/update", {
			id: "p-early",

			increment: 25,

			message: "before task",
		});

		expect(UpdateProgress).not.toHaveBeenCalled();

		const Report = { report: vi.fn() };

		void Task()!(Report);

		expect(Report.report).toHaveBeenCalledWith({
			increment: 25,

			message: "before task",
		});

		await Bridge.Emit("sky://progress/complete", { id: "p-early" });
	});

	it("resolves a cancellable progress task when its cancel callback runs", async () => {
		const { Bridge, DismissProgress, OnDidCancel, Task } =
			await BuildInstall();

		await Bridge.Emit("sky://progress/begin", {
			cancellable: true,

			id: "p-cancel",

			title: "Cancel me",
		});

		let Settled = false;

		void Task()!({ report: vi.fn() }).then(() => {
			Settled = true;
		});

		expect(Settled).toBe(false);

		OnDidCancel()?.();

		await Flush();

		expect(Settled).toBe(true);

		expect(DismissProgress).not.toHaveBeenCalled();
	});

	it("ignores stale cancellable progress callbacks after the id is reused", async () => {
		const { Bridge, Calls, Task, OnDidCancel } = await BuildInstall();

		await Bridge.Emit("sky://progress/begin", {
			cancellable: true,

			id: "p-reuse",

			title: "First",
		});

		const FirstTask = Task()!;

		const FirstCancel = OnDidCancel()!;

		await Bridge.Emit("sky://progress/begin", {
			cancellable: true,

			id: "p-reuse",

			title: "Second",
		});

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

		FirstCancel();

		await Flush();

		expect(
			Calls.some(
				(Call) =>
					Call.Args?.method === "cocoon:notify" &&
					Call.Args.params?.[0] === "progress.cancel",
			),
		).toBe(false);

		void SecondTask(SecondReport).then(() => {
			SecondSettled = true;
		});

		await Bridge.Emit("sky://progress/update", {
			id: "p-reuse",

			increment: 5,

			message: "second",
		});

		expect(FirstReport.report).not.toHaveBeenCalled();

		expect(SecondReport.report).toHaveBeenCalledWith({
			increment: 5,

			message: "second",
		});

		await Bridge.Emit("sky://progress/complete", { id: "p-reuse" });

		await Flush();

		expect(SecondSettled).toBe(true);
	});

	it("relays terminal property changes and workspace changes as DOM events", async () => {
		const { Bridge, Dispatched } = await BuildInstall();

		await Bridge.Emit("sky://terminal/property-changed", {
			id: 1,

			property: { type: "cwd", value: "/workspace" },
		});

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:terminal:property-changed",
			),
		).toBe(true);

		await Bridge.Emit("sky://workspaces/changed", {
			added: ["file:///w"],

			folders: [],

			removed: [],
		});

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:workspaces:changed",
			),
		).toBe(true);
	});

	it("yields terminal providers and instance notifications to stock under native RPC", async () => {
		Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

		const TerminalService = {
			instances: [],

			onAnyInstanceSelectionChange: () => ({ dispose: () => {} }),

			onDidChangeActiveInstance: () => ({ dispose: () => {} }),

			onDidChangeInstances: () => ({ dispose: () => {} }),
		};

		const ProfileService = {
			onDidChangeAvailableProfiles: () => ({ dispose: () => {} }),
		};

		const { Bridge, Calls } = await BuildInstall({
			Terminal: TerminalService,

			TerminalProfile: ProfileService,
		});

		await Bridge.Emit("sky://terminal/create", {
			extHostTerminalId: "ext-1",

			id: "1",

			name: "native",

			pid: 1234,
		});

		await Bridge.Emit("sky://terminal/data", { data: "hello", id: 1 });

		await Flush();

		expect(
			Calls.some(
				(Call) =>
					Call.Command === "MountainIPCInvoke" &&
					(Call.Args?.method === "Terminal.GetProviders" ||
						Call.Args?.method ===
							"Terminal.CreateContributedProfileTerminal" ||
						Call.Args?.method === "localPty:setActive"),
			),
		).toBe(false);

		expect(
			Calls.some(
				(Call) =>
					Call.Args?.method === "cocoon:notify" &&
					Call.Args.params?.[0] === "$acceptTerminalSelection",
			),
		).toBe(false);
	});
});

describe("terminal bridge cross-package contracts", () => {
	it("emits trusted OSC 633 command and cwd sequences from the bundled shell scripts", () => {
		for (const Marker of ["E;", "Cwd=", "633;C", "633;D", "VSCODE_NONCE"]) {
			expect(ShellIntegrationScripts, Marker).toContain(Marker);
		}

		expect(
			Read("Element/Mountain/scripts/shell-integration/powershell.ps1"),
		).toContain("PSConsoleHostReadLine");
	});
});
