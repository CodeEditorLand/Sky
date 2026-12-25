/**
 * # Sky/Test/TaskServiceBridge.test.ts: behavior tests for the workbench ITaskService bootstrap.
 *
 * @module Test/TaskServiceBridge
 *
 * ## Contract
 *
 * - `InstallTaskServiceBootstrap()` calls `TaskService.registerSupportedExecutions(true, true, true)`
 *   and `TaskService.registerTaskSystem("file", info)` once per service instance,
 *   with the numeric `Platform` enum (`win32` -> 3) and a working `ITaskSystemInfo`
 *   (`resolveVariables` / `findExecutable` forward through `cocoon:request`).
 * - `resolveVariables` strips the `${...}` wrapper from returned keys (the workbench
 *   `VariableResolver` looks names up without it) and falls back to the exposed
 *   `IConfigurationResolverService.resolveWithInteraction` for unresolved variables.
 * - The installer wraps `Terminal.createTerminal` so `IShellLaunchConfig.executable`
 *   / `args` become Mountain's `shellPath` / `shellArgs` (arrays copied, Windows
 *   joined strings split into argv tokens), without mutating the caller's object and
 *   without touching custom-PTY / extension launch configs.
 * - When `Terminal.whenConnected` never resolves, `_tasksReconnected` is forced to
 *   `true` after 1500 ms and `_onDidReconnectToTasks` fires, so `Tasks: Run Task` is
 *   no longer a silent no-op.
 * - The default export retries on `cel:services-ready` when the services bag is not
 *   published yet.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - The fake task/terminal services only model the fields the bootstrap touches;
 *   the real workbench `AbstractTaskService` and terminal backend are not executed.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import InstallTaskService, {
	InstallTaskServiceBootstrap,
} from "../Source/Function/Sky/Bridge/InstallTaskService.js";

import {
	InstallFakeDOM,
	InstallFakeServices,
	InstallFakeTauri,
} from "./FakeBridge.js";

const CreateFakeTaskService = () => {
	const ReconnectEvents: number[] = [];

	const Service: any = {
		_tasksReconnected: false,

		_onDidReconnectToTasks: {
			fire: () => {
				ReconnectEvents.push(Date.now());
			},
		},

		get isReconnected() {
			return this._tasksReconnected;
		},

		registerSupportedExecutions: vi.fn(),

		registerTaskSystem: vi.fn(),
	};

	return { ReconnectEvents, Service };
};

const CreateFakeTerminalService = () => {
	const Service: any = {
		whenConnected: new Promise<void>(() => {
			/* never resolves: simulates the blank-terminal reconnect stall */
		}),

		createTerminal: vi.fn(async (Options: any) => Options),
	};

	return Service;
};

beforeEach(() => {
	InstallFakeDOM();

	InstallFakeServices(null);
});

afterEach(() => {
	vi.useRealTimers();

	InstallFakeServices(null);
});

describe("InstallTaskService bootstrap", () => {
	it("registers supported executions and the file task system exactly once", () => {
		const { Service: TaskService } = CreateFakeTaskService();

		const Terminal = CreateFakeTerminalService();

		InstallFakeServices({ TaskService, Terminal });

		expect(InstallTaskServiceBootstrap()).toBe(true);

		expect(TaskService.registerSupportedExecutions).toHaveBeenCalledTimes(1);

		expect(TaskService.registerSupportedExecutions).toHaveBeenCalledWith(
			true,
			true,
			true,
		);

		expect(TaskService.registerTaskSystem).toHaveBeenCalledTimes(1);

		const [Key, Info] = TaskService.registerTaskSystem.mock.calls[0];

		expect(Key).toBe("file");

		expect(typeof Info.platform).toBe("number");

		expect([1, 2, 3]).toContain(Info.platform);

		expect(typeof Info.uriProvider).toBe("function");

		expect(typeof Info.resolveVariables).toBe("function");

		expect(typeof Info.findExecutable).toBe("function");

		// Idempotent: a second call must not register duplicate task-system entries.
		expect(InstallTaskServiceBootstrap()).toBe(true);

		expect(TaskService.registerSupportedExecutions).toHaveBeenCalledTimes(1);

		expect(TaskService.registerTaskSystem).toHaveBeenCalledTimes(1);
	});

	it("forwards task variable and executable lookups through cocoon:request", async () => {
		const { Calls } = InstallFakeTauri(async (Command, Args) => {
			if (Command !== "MountainIPCInvoke") return undefined;

			if (Args?.method !== "cocoon:request") return undefined;

			const [Method] = Args.params;

			if (Method === "$resolveVariables") {
				return {
					process: "C:\\Program Files\\PowerShell\\7\\pwsh.exe",
					variables: {
						"${workspaceFolder}": "C:\\Scratch",
						"${env:FOO}": "bar",
					},
				};
			}

			if (Method === "$findExecutable") {
				return "C:\\Program Files\\PowerShell\\7\\pwsh.exe";
			}

			return undefined;
		});

		const { Service: TaskService } = CreateFakeTaskService();

		const Terminal = CreateFakeTerminalService();

		InstallFakeServices({ TaskService, Terminal });

		InstallTaskServiceBootstrap();

		const [, Info] = TaskService.registerTaskSystem.mock.calls[0];

		const Resolved = await Info.resolveVariables(
			{
				name: "scratch",

				uri: {
					scheme: "file",

					path: "/scratch",

					toJSON: () => ({ scheme: "file", path: "/scratch" }),
				},
			},

			{ variables: ["${workspaceFolder}", "${env:FOO}"] },

			2,
		);

		expect(Resolved.variables.get("workspaceFolder")).toBe("C:\\Scratch");

		expect(Resolved.variables.get("env:FOO")).toBe("bar");

		expect(Resolved.process).toBe(
			"C:\\Program Files\\PowerShell\\7\\pwsh.exe",
		);

		const Executable = await Info.findExecutable(
			"pwsh",
			"C:\\Scratch",

			["C:\\Windows\\System32"],
		);

		expect(Executable).toBe("C:\\Program Files\\PowerShell\\7\\pwsh.exe");

		const Request = Calls.find(
			(Call) =>
				Call.Command === "MountainIPCInvoke" &&
				Call.Args?.method === "cocoon:request" &&
				Call.Args?.params?.[0] === "$resolveVariables",
		);

		expect(Request).toBeDefined();

		expect(Request!.Args.params[1][0]).toEqual({
			scheme: "file",

			path: "/scratch",
		});

		expect(Request!.Args.params[1][1]).toEqual({
			process: undefined,

			variables: ["${workspaceFolder}", "${env:FOO}"],
		});
	});

	it("falls back to the exposed configuration resolver when Cocoon is unavailable", async () => {
		InstallFakeTauri(async () => {
			throw new Error("Cocoon unavailable");
		});

		const { Service: TaskService } = CreateFakeTaskService();

		const Terminal = CreateFakeTerminalService();

		const resolveWithInteraction = vi.fn(async () => {
			return new Map<string, string>([["workspaceFolder", "C:\\Scratch"]]);
		});

		InstallFakeServices({
			ConfigurationResolver: { resolveWithInteraction },

			TaskService,

			Terminal,
		});

		InstallTaskServiceBootstrap();

		const [, Info] = TaskService.registerTaskSystem.mock.calls[0];

		const Folder = { name: "scratch", uri: { scheme: "file", path: "/scratch" } };

		const Resolved = await Info.resolveVariables(
			Folder,

			{ variables: ["${workspaceFolder}"] },

			2,
		);

		expect(resolveWithInteraction).toHaveBeenCalledWith(
			Folder,

			["${workspaceFolder}"],

			"tasks",

			undefined,

			2,
		);

		expect(Resolved.variables.get("workspaceFolder")).toBe("C:\\Scratch");
	});

	it("adapts IShellLaunchConfig executable/args into Mountain shellPath/shellArgs", async () => {
		const { Service: TaskService } = CreateFakeTaskService();

		const Terminal = CreateFakeTerminalService();

		InstallFakeServices({ TaskService, Terminal });

		// The bootstrap wraps createTerminal; keep the original spy to
		// inspect the adapted arguments passed through the wrapper.
		const RawCreateTerminal = Terminal.createTerminal;

		InstallTaskServiceBootstrap();

		const ArrayConfig = {
			executable: "C:\\Program Files\\PowerShell\\7\\pwsh.exe",

			args: ["-NoLogo", "-Command", "echo hi"],

			name: "Scratch: run all tests",

			type: "Task",
		};

		await Terminal.createTerminal({ config: ArrayConfig });

		const SentArray = RawCreateTerminal.mock.calls[0][0].config;

		expect(SentArray.shellPath).toBe(
			"C:\\Program Files\\PowerShell\\7\\pwsh.exe",
		);

		expect(SentArray.shellArgs).toEqual([
			"-NoLogo",
			"-Command",
			"echo hi",
		]);

		// The caller's object is never mutated.
		expect(ArrayConfig).not.toHaveProperty("shellPath");

		expect(ArrayConfig).not.toHaveProperty("shellArgs");

		const StringConfig = {
			executable: "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",

			args: '-NoProfile -Command "& \'C:\\Program Files\\x.ps1\' -Only js"',
		};

		await Terminal.createTerminal({ config: StringConfig });

		const SentString = RawCreateTerminal.mock.calls[1][0].config;

		expect(SentString.shellPath).toBe(
			"C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
		);

		expect(SentString.shellArgs).toEqual([
			"-NoProfile",
			"-Command",
			"& 'C:\\Program Files\\x.ps1' -Only js",
		]);

		// Custom-PTY and extension launch configs pass through untouched.
		const Custom = {
			customPtyImplementation: () => ({}),

			name: "extension terminal",
		};

		await Terminal.createTerminal({ config: Custom });

		expect(RawCreateTerminal.mock.calls[2][0].config).toBe(Custom);

		// Explicit Mountain-style keys win and are not overwritten.
		const Explicit = {
			executable: "ignored.exe",

			args: ["ignored"],

			shellPath: "C:\\explicit.exe",

			shellArgs: ["-Explicit"],
		};

		await Terminal.createTerminal({ config: Explicit });

		expect(RawCreateTerminal.mock.calls[3][0].config).toBe(Explicit);
	});

	it("forces _tasksReconnected when Terminal.whenConnected never resolves", () => {
		vi.useFakeTimers();

		const { ReconnectEvents, Service: TaskService } = CreateFakeTaskService();

		const Terminal = CreateFakeTerminalService();

		InstallFakeServices({ TaskService, Terminal });

		InstallTaskServiceBootstrap();

		expect(TaskService._tasksReconnected).toBe(false);

		vi.advanceTimersByTime(1499);

		expect(TaskService._tasksReconnected).toBe(false);

		vi.advanceTimersByTime(1);

		expect(TaskService._tasksReconnected).toBe(true);

		expect(ReconnectEvents.length).toBe(1);
	});

	it("leaves an already-reconnected task service untouched", () => {
		vi.useFakeTimers();

		const { ReconnectEvents, Service: TaskService } = CreateFakeTaskService();

		TaskService._tasksReconnected = true;

		const Terminal = CreateFakeTerminalService();

		InstallFakeServices({ TaskService, Terminal });

		InstallTaskServiceBootstrap();

		vi.advanceTimersByTime(5000);

		expect(TaskService._tasksReconnected).toBe(true);

		expect(ReconnectEvents.length).toBe(0);
	});

	it("retries on cel:services-ready when the services bag is published later", async () => {
		vi.useFakeTimers();

		await InstallTaskService({ Register: async () => {} });

		const { Service: TaskService } = CreateFakeTaskService();

		const Terminal = CreateFakeTerminalService();

		InstallFakeServices({ TaskService, Terminal });

		(globalThis as any).window.Dispatch("cel:services-ready");

		expect(TaskService.registerSupportedExecutions).toHaveBeenCalledTimes(1);

		expect(TaskService.registerTaskSystem).toHaveBeenCalledTimes(1);
	});
});
