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
 * - `ITaskService.onDidStateChange` is subscribed once: `Start` sends
 *   `cocoon:notify` `ExtHostTaskService$onDidStartTask` with
 *   `[executionDTO, terminalId, definitionDTO]` (three elements so Cocoon's
 *   `startId` defaults to the execution id), `ProcessStarted`/`ProcessEnded`
 *   send the process notifications, `End`/`Terminated` send `$onDidEndTask`
 *   (deduplicated per task+terminal) and emit `sky://task/completed` through
 *   `plugin:event|emit`, and problem-matcher events send
 *   `$onDidStartTaskProblemMatchers`/`$onDidEndTaskProblemMatchers`. The task
 *   DTO mirrors vanilla `TaskDTO.from` so Cocoon's `ExtHostTask` revives a valid
 *   `vscode.Task`.
 * - `IShellLaunchConfig.env` is normalized to a string map on the adapted launch
 *   config (caller's object untouched) so task-specific env reaches Mountain.
 * - `ProblemMatcherRegistry.readyPromise` is replaced with a race of the original
 *   promise and a 1500 ms timeout so `AbstractTaskService`'s `onReady()` awaits in
 *   `getWorkspaceTasks` / `_executeTask` / `_reRunTaskCommand` settle when Land's
 *   extension-point handlers never fire; an early original resolution still wins
 *   and a second bootstrap does not re-wrap the gate.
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
	Flush,
	InstallFakeServices,
	InstallFakeTauri,
} from "./FakeBridge.js";

const CreateFakeTaskService = () => {
	const ReconnectEvents: number[] = [];

	const Listeners: Array<(Event: any) => void> = [];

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

		Emit: (Event: any) => {
			for (const Listener of [...Listeners]) Listener(Event);
		},

		Listeners,

		onDidStateChange: (Listener: (Event: any) => void) => {
			Listeners.push(Listener);

			return {
				dispose: () => {
					const Index = Listeners.indexOf(Listener);

					if (Index >= 0) Listeners.splice(Index, 1);
				},
			};
		},

		registerSupportedExecutions: vi.fn(),

		registerTaskSystem: vi.fn(),
	};

	return { ReconnectEvents, Service };
};

const CreateFakeTask = () => {
	const Folder: any = {
		index: 0,

		name: "scratch",

		uri: {
			authority: "",

			fragment: "",

			path: "/scratch",

			query: "",

			scheme: "file",

			toJSON: () => ({
				authority: "",

				fragment: "",

				path: "/scratch",

				query: "",

				scheme: "file",
			}),
		},
	};

	const Task: any = {
		_id: "scratch.run-all.tests",

		_label: "Scratch: run all tests",

		_source: {
			config: { workspaceFolder: Folder },

			kind: "workspace",

			label: "Workspace",
		},

		command: {
			args: [],

			name: "powershell -NoProfile -ExecutionPolicy Bypass -File tests/run-all.ps1",

			presentation: { echo: true, reveal: 1 },

			runtime: 1,
		},

		configurationProperties: {
			group: { _id: "test", isDefault: true },

			identifier: "scratch.run-all.tests",

			isBackground: false,

			name: "Scratch: run all tests",

			problemMatchers: [],
		},

		getDefinition: () => ({
			_key: "scratch.run-all.tests",

			id: "scratch.run-all.tests",

			type: "shell",
		}),

		getTaskExecution() {
			return { id: this._id, task: this };
		},

		getWorkspaceFolder: () => Folder,

		hasDefinedMatchers: false,

		runOptions: { reevaluateOnRerun: true },

		type: "$customized",
	};

	return { Folder, Task };
};

const MakeTaskEvent = (
	Task: any,

	Kind: string,

	Extra: Record<string, unknown> = {},
) => ({
	__task: Task,

	group: { _id: "test", isDefault: true },

	kind: Kind,

	runType: "singleRun",

	taskId: Task._id,

	taskName: Task.configurationProperties.name,

	...Extra,
});

const CreateFakeTerminalService = () => {
	return {
		createTerminal: vi.fn(async (Options: any) => Options),

		whenConnected: new Promise<void>(() => {
			/* never resolves: simulates the blank-terminal reconnect stall */
		}),
	} satisfies any;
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

		expect(TaskService.registerSupportedExecutions).toHaveBeenCalledTimes(
			1,
		);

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

		expect(TaskService.registerSupportedExecutions).toHaveBeenCalledTimes(
			1,
		);

		expect(TaskService.registerTaskSystem).toHaveBeenCalledTimes(1);
	});

	it("bootstraps the workbench task service under native extension-host RPC", async () => {
		const Global = globalThis as unknown as {
			__LAND_EXTHOST_NATIVE_RPC__?: unknown;
		};

		const Original = Global.__LAND_EXTHOST_NATIVE_RPC__;

		Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

		try {
			const { Service: TaskService } = CreateFakeTaskService();

			const Terminal = CreateFakeTerminalService();

			const RawCreateTerminal = Terminal.createTerminal;

			InstallFakeServices({ TaskService, Terminal });

			expect(InstallTaskServiceBootstrap()).toBe(true);

			expect(
				TaskService.registerSupportedExecutions,
			).toHaveBeenCalledWith(true, true, true);

			expect(TaskService.registerTaskSystem).toHaveBeenCalledTimes(1);

			expect(TaskService.registerTaskSystem.mock.calls[0]![0]).toBe(
				"file",
			);

			expect(TaskService.Listeners).toHaveLength(1);

			await Terminal.createTerminal({
				config: {
					args: ["-Command", "echo native"],

					executable:
						"C:\\Program Files\\PowerShell\\7\\pwsh.exe",

					name: "Native: run task",

					type: "Task",
				},
			});

			const Sent = RawCreateTerminal.mock.calls[0]![0].config;

			expect(Sent.shellPath).toBe(
				"C:\\Program Files\\PowerShell\\7\\pwsh.exe",
			);

			expect(Sent.shellArgs).toEqual(["-Command", "echo native"]);

			// Idempotent: a second call must not register duplicate entries.
			expect(InstallTaskServiceBootstrap()).toBe(true);

			expect(
				TaskService.registerSupportedExecutions,
			).toHaveBeenCalledTimes(1);

			expect(TaskService.registerTaskSystem).toHaveBeenCalledTimes(1);
		} finally {
			if (Original === undefined)
				delete Global.__LAND_EXTHOST_NATIVE_RPC__;
			else Global.__LAND_EXTHOST_NATIVE_RPC__ = Original;
		}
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
						"${env:FOO}": "bar",
						"${workspaceFolder}": "C:\\Scratch",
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
					path: "/scratch",

					scheme: "file",

					toJSON: () => ({ path: "/scratch", scheme: "file" }),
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

		expect(
			await Info.findExecutable(
				"pwsh",

				"C:\\Scratch",

				["C:\\Windows\\System32"],
			),
		).toBe("C:\\Program Files\\PowerShell\\7\\pwsh.exe");

		const Request = Calls.find(
			(Call) =>
				Call.Command === "MountainIPCInvoke" &&
				Call.Args?.method === "cocoon:request" &&
				Call.Args?.params?.[0] === "$resolveVariables",
		);

		expect(Request).toBeDefined();

		expect(Request!.Args.params[1][0]).toEqual({
			path: "/scratch",

			scheme: "file",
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
			return new Map<string, string>([
				["workspaceFolder", "C:\\Scratch"],
			]);
		});

		InstallFakeServices({
			ConfigurationResolver: { resolveWithInteraction },

			TaskService,

			Terminal,
		});

		InstallTaskServiceBootstrap();

		const [, Info] = TaskService.registerTaskSystem.mock.calls[0];

		const Folder = {
			name: "scratch",
			uri: { path: "/scratch", scheme: "file" },
		};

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
			args: ["-NoLogo", "-Command", "echo hi"],

			executable: "C:\\Program Files\\PowerShell\\7\\pwsh.exe",

			name: "Scratch: run all tests",

			type: "Task",
		};

		await Terminal.createTerminal({ config: ArrayConfig });

		const SentArray = RawCreateTerminal.mock.calls[0][0].config;

		expect(SentArray.shellPath).toBe(
			"C:\\Program Files\\PowerShell\\7\\pwsh.exe",
		);

		expect(SentArray.shellArgs).toEqual(["-NoLogo", "-Command", "echo hi"]);

		// The caller's object is never mutated.
		expect(ArrayConfig).not.toHaveProperty("shellPath");

		expect(ArrayConfig).not.toHaveProperty("shellArgs");

		await Terminal.createTerminal({
			config: {
				args: "-NoProfile -Command \"& 'C:\\Program Files\\x.ps1' -Only js\"",

				executable:
					"C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
			},
		});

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
			args: ["ignored"],

			executable: "ignored.exe",

			shellArgs: ["-Explicit"],

			shellPath: "C:\\explicit.exe",
		};

		await Terminal.createTerminal({ config: Explicit });

		expect(RawCreateTerminal.mock.calls[3][0].config).toBe(Explicit);

		// Task-specific env is normalized to strings (null/unset entries dropped)
		// without mutating the caller's map.
		const EnvConfig = {
			args: ["-Command", "echo hi"],

			cwd: { fsPath: "C:\\Scratch", path: "/C:/Scratch", scheme: "file" },

			env: { RETRIES: 2, SCRATCH_MODE: "js", UNSET: null },

			executable: "C:\\Program Files\\PowerShell\\7\\pwsh.exe",
		};

		await Terminal.createTerminal({ config: EnvConfig });

		const SentEnv = RawCreateTerminal.mock.calls[4][0].config;

		expect(SentEnv.env).toEqual({ RETRIES: "2", SCRATCH_MODE: "js" });

		expect(SentEnv.cwd).toBe("C:\\Scratch");

		expect(EnvConfig.env).toEqual({
			RETRIES: 2,

			SCRATCH_MODE: "js",

			UNSET: null,
		});

		expect(EnvConfig.cwd).toEqual({
			fsPath: "C:\\Scratch",

			path: "/C:/Scratch",

			scheme: "file",
		});
	});

	it("installs the launch adapter through a delayed-service proxy cache", async () => {
		const Raw = vi.fn(async (Options: any) => Options);

		const Real: any = { createTerminal: Raw };

		// Mirrors VS Code InstantiationService's delayed-service Proxy: `get`
		// caches `obj[key].bind(obj)` on the target, `set` writes the real
		// instance. Assigning without dropping the cache leaves the wrapper inert.
		const ProxyService: any = new Proxy(Object.create(null), {
			get(Target: any, Key: any) {
				if (Key in Target) return Target[Key];

				const Value = Real[Key];

				if (typeof Value !== "function") return Value;

				const Bound = Value.bind(Real);

				Target[Key] = Bound;

				return Bound;
			},

			getPrototypeOf() {
				return Object.prototype;
			},

			set(_Target, Key: any, Value: any) {
				Real[Key] = Value;

				return true;
			},
		});

		const { Service: TaskService } = CreateFakeTaskService();

		InstallFakeServices({ TaskService, Terminal: ProxyService });

		InstallTaskServiceBootstrap();

		const Config = {
			args: "-NoLogo -Command powershell -NoProfile -ExecutionPolicy Bypass -File tests/run-all.ps1 -Only js",

			cwd: { fsPath: "D:\\Scratch", path: "/D:/Scratch", scheme: "file" },

			executable:
				"C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",

			name: "Scratch: run JS tests",

			type: "Task",
		};

		await ProxyService.createTerminal({ config: Config });

		expect(Raw).toHaveBeenCalledTimes(1);

		const Sent = Raw.mock.calls[0][0].config;

		expect(Sent.shellPath).toBe(Config.executable);

		expect(Sent.shellArgs).toEqual([
			"-NoLogo",

			"-Command",

			"powershell",

			"-NoProfile",

			"-ExecutionPolicy",

			"Bypass",

			"-File",

			"tests/run-all.ps1",

			"-Only",

			"js",
		]);

		expect(Sent.cwd).toBe("D:\\Scratch");

		expect(Config).not.toHaveProperty("shellPath");

		expect(Config).not.toHaveProperty("shellArgs");

		// A second bootstrap must not wrap the method twice.
		InstallTaskServiceBootstrap();

		await ProxyService.createTerminal({ config: Config });

		expect(Raw).toHaveBeenCalledTimes(2);

		expect(Raw.mock.calls[1][0].config.shellPath).toBe(Config.executable);
	});

	it("forces _tasksReconnected when Terminal.whenConnected never resolves", () => {
		vi.useFakeTimers();

		const { ReconnectEvents, Service: TaskService } =
			CreateFakeTaskService();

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

		const { ReconnectEvents, Service: TaskService } =
			CreateFakeTaskService();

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

		expect(TaskService.registerSupportedExecutions).toHaveBeenCalledTimes(
			1,
		);

		expect(TaskService.registerTaskSystem).toHaveBeenCalledTimes(1);
	});

	it("forwards workbench task lifecycle to Cocoon and emits sky://task/completed", async () => {
		const { Calls } = InstallFakeTauri(async (Command) => {
			if (Command === "plugin:event|emit") return null;

			if (Command === "MountainIPCInvoke") return null;

			return undefined;
		});

		const { Service: TaskService } = CreateFakeTaskService();

		const Terminal = CreateFakeTerminalService();

		InstallFakeServices({ TaskService, Terminal });

		InstallTaskServiceBootstrap();

		expect(TaskService.Listeners.length).toBe(1);

		const { Task } = CreateFakeTask();

		TaskService.Emit(MakeTaskEvent(Task, "start", { terminalId: 7 }));

		TaskService.Emit(
			MakeTaskEvent(Task, "processStarted", {
				processId: 1234,

				terminalId: 7,
			}),
		);

		TaskService.Emit(
			MakeTaskEvent(Task, "processEnded", {
				exitCode: 0,

				terminalId: 7,
			}),
		);

		// `Terminated` carries the terminal id while `End` does not; both must
		// collapse into one end notification per run.
		TaskService.Emit(MakeTaskEvent(Task, "terminated", { terminalId: 7 }));

		TaskService.Emit(MakeTaskEvent(Task, "end"));

		await Flush();

		const Notify = Calls.filter(
			(Call) =>
				Call.Command === "MountainIPCInvoke" &&
				Call.Args?.method === "cocoon:notify",
		).map((Call) => ({
			method: Call.Args.params[0],

			payload: Call.Args.params[1],
		}));

		expect(Notify.map((Each) => Each.method)).toEqual([
			"ExtHostTaskService$onDidStartTask",

			"ExtHostTaskService$onDidStartTaskProcess",

			"ExtHostTaskService$onDidEndTaskProcess",

			"ExtHostTaskService$onDidEndTask",
		]);

		const Start = Notify[0].payload;

		expect(Array.isArray(Start)).toBe(true);

		// Three positional args only: Cocoon defaults `startId` to execution.id.
		expect(Start.length).toBe(3);

		expect(Start[0].id).toBe("scratch.run-all.tests");

		expect(Start[0].task).toMatchObject({
			_id: "scratch.run-all.tests",

			definition: { id: "scratch.run-all.tests", type: "shell" },

			execution: {
				commandLine:
					"powershell -NoProfile -ExecutionPolicy Bypass -File tests/run-all.ps1",
			},

			group: { _id: "test", isDefault: true },

			hasDefinedMatchers: false,

			isBackground: false,

			name: "Scratch: run all tests",

			presentationOptions: { echo: true, reveal: 1 },

			problemMatchers: [],

			runOptions: { reevaluateOnRerun: true },

			source: {
				extensionId: "$core",

				label: "Workspace",

				scope: {
					authority: "",

					fragment: "",

					path: "/scratch",

					query: "",

					scheme: "file",
				},
			},
		});

		expect(Start[0].task.definition).not.toHaveProperty("_key");

		expect(Start[1]).toBe(7);

		expect(Start[2]).toEqual({
			id: "scratch.run-all.tests",

			type: "shell",
		});

		expect(Notify[1].payload).toEqual({
			id: "scratch.run-all.tests",

			processId: 1234,
		});

		expect(Notify[2].payload).toEqual({
			exitCode: 0,

			id: "scratch.run-all.tests",
		});

		expect(Notify[3].payload[0].id).toBe("scratch.run-all.tests");

		const Emits = Calls.filter(
			(Call) => Call.Command === "plugin:event|emit",
		);

		expect(Emits.length).toBe(1);

		expect(Emits[0].Args).toEqual({
			event: "sky://task/completed",

			payload: {
				exitCode: 0,

				id: 0,

				name: "Scratch: run all tests",

				state: "ended",

				taskId: "scratch.run-all.tests",
			},
		});
	});

	it("emits sky://task/completed for a terminated task and forwards problem matcher events", async () => {
		const { Calls } = InstallFakeTauri(async () => null);

		const { Service: TaskService } = CreateFakeTaskService();

		const Terminal = CreateFakeTerminalService();

		InstallFakeServices({ TaskService, Terminal });

		InstallTaskServiceBootstrap();

		const { Task } = CreateFakeTask();

		TaskService.Emit(MakeTaskEvent(Task, "start", { terminalId: 3 }));

		TaskService.Emit(
			MakeTaskEvent(Task, "problemMatcherStarted", { terminalId: 3 }),
		);

		TaskService.Emit(
			MakeTaskEvent(Task, "problemMatcherEnded", {
				hasErrors: true,

				terminalId: 3,
			}),
		);

		TaskService.Emit(
			MakeTaskEvent(Task, "problemMatcherFoundErrors", { terminalId: 3 }),
		);

		TaskService.Emit(MakeTaskEvent(Task, "terminated", { terminalId: 3 }));

		await Flush();

		const Notify = Calls.filter(
			(Call) =>
				Call.Command === "MountainIPCInvoke" &&
				Call.Args?.method === "cocoon:notify",
		).map((Call) => ({
			method: Call.Args.params[0],

			payload: Call.Args.params[1],
		}));

		expect(Notify.map((Each) => Each.method)).toEqual([
			"ExtHostTaskService$onDidStartTask",

			"ExtHostTaskService$onDidStartTaskProblemMatchers",

			"ExtHostTaskService$onDidEndTaskProblemMatchers",

			"ExtHostTaskService$onDidEndTaskProblemMatchers",

			"ExtHostTaskService$onDidEndTask",
		]);

		expect(Notify[1].payload.execution.task._id).toBe(
			"scratch.run-all.tests",
		);

		expect(Notify[2].payload.hasErrors).toBe(true);

		expect(Notify[3].payload.hasErrors).toBe(true);

		const Emits = Calls.filter(
			(Call) => Call.Command === "plugin:event|emit",
		);

		expect(Emits.length).toBe(1);

		expect(Emits[0].Args.payload).toMatchObject({
			id: 0,

			name: "Scratch: run all tests",

			state: "ended",

			taskId: "scratch.run-all.tests",
		});

		expect(Emits[0].Args.payload.exitCode).toBeUndefined();
	});

	it("reserves and ends a custom-execution task start with the vanilla startId shape", async () => {
		const { Calls } = InstallFakeTauri(async (Command) => {
			if (Command === "plugin:event|emit") return null;

			if (Command === "MountainIPCInvoke") return null;

			return undefined;
		});

		const { Service: TaskService } = CreateFakeTaskService();

		const Terminal = CreateFakeTerminalService();

		InstallFakeServices({ TaskService, Terminal });

		InstallTaskServiceBootstrap();

		const { Task } = CreateFakeTask();

		const CustomTask = {
			...Task,

			command: {
				...Task.command,

				name: "extension custom execution",

				runtime: 3,
			},
		};

		TaskService.Emit(MakeTaskEvent(CustomTask, "customExecutionAccepted"));

		TaskService.Emit(MakeTaskEvent(CustomTask, "start", { terminalId: 7 }));

		TaskService.Emit(MakeTaskEvent(CustomTask, "customExecutionFinished"));

		// `End` after `CustomExecutionFinished` must not send a second end.
		TaskService.Emit(MakeTaskEvent(CustomTask, "end"));

		await Flush();

		const Notify = Calls.filter(
			(Call) =>
				Call.Command === "MountainIPCInvoke" &&
				Call.Args?.method === "cocoon:notify",
		).map((Call) => ({
			method: Call.Args.params[0],

			payload: Call.Args.params[1],
		}));

		expect(Notify.map((Each) => Each.method)).toEqual([
			"ExtHostTaskService$onWillStartTask",

			"ExtHostTaskService$onDidStartTask",

			"ExtHostTaskService$onDidEndTask",
		]);

		const WillStart = Notify[0].payload;

		expect(WillStart[0]).toBe("scratch.run-all.tests");

		expect(typeof WillStart[1]).toBe("string");

		expect(WillStart[1].length).toBeGreaterThan(0);

		const StartID = WillStart[1];

		const Start = Notify[1].payload;

		expect(Start.length).toBe(4);

		expect(Start[0].id).toBe("scratch.run-all.tests");

		expect(Start[0].task.execution).toEqual({
			customExecution: "customExecution",
		});

		expect(Start[1]).toBe(7);

		expect(Start[3]).toBe(StartID);

		const End = Notify[2].payload;

		expect(End.length).toBe(2);

		expect(End[0].id).toBe("scratch.run-all.tests");

		expect(End[1]).toBe(StartID);

		const Emits = Calls.filter(
			(Call) => Call.Command === "plugin:event|emit",
		);

		expect(Emits.length).toBe(1);

		expect(Emits[0].Args.payload).toMatchObject({
			state: "ended",

			taskId: "scratch.run-all.tests",
		});
	});

	it("reserves a custom-execution start on Start and ends once on Terminated", async () => {
		const { Calls } = InstallFakeTauri(async (Command) => {
			if (Command === "plugin:event|emit") return null;

			if (Command === "MountainIPCInvoke") return null;

			return undefined;
		});

		const { Service: TaskService } = CreateFakeTaskService();

		const Terminal = CreateFakeTerminalService();

		InstallFakeServices({ TaskService, Terminal });

		InstallTaskServiceBootstrap();

		const { Task } = CreateFakeTask();

		const CustomTask = {
			...Task,

			command: { ...Task.command, runtime: 3 },
		};

		// No `CustomExecutionAccepted` first: `Start` itself reserves.
		TaskService.Emit(MakeTaskEvent(CustomTask, "start", { terminalId: 4 }));

		// A duplicate accepted event reuses the reservation.
		TaskService.Emit(MakeTaskEvent(CustomTask, "customExecutionAccepted"));

		TaskService.Emit(
			MakeTaskEvent(CustomTask, "terminated", { terminalId: 4 }),
		);

		TaskService.Emit(MakeTaskEvent(CustomTask, "end"));

		await Flush();

		const Notify = Calls.filter(
			(Call) =>
				Call.Command === "MountainIPCInvoke" &&
				Call.Args?.method === "cocoon:notify",
		).map((Call) => ({
			method: Call.Args.params[0],

			payload: Call.Args.params[1],
		}));

		expect(Notify.map((Each) => Each.method)).toEqual([
			"ExtHostTaskService$onWillStartTask",

			"ExtHostTaskService$onDidStartTask",

			"ExtHostTaskService$onDidEndTask",
		]);

		const StartID = Notify[0].payload[1];

		expect(Notify[1].payload.length).toBe(4);

		expect(Notify[1].payload[3]).toBe(StartID);

		expect(Notify[2].payload.length).toBe(2);

		expect(Notify[2].payload[1]).toBe(StartID);
	});

	it("relays cel:task:completed directly when Tauri emit is unavailable", async () => {
		const { Dispatched } = InstallFakeDOM();

		InstallFakeTauri(async () => {
			throw new Error("event emit denied");
		});

		const { Service: TaskService } = CreateFakeTaskService();

		const Terminal = CreateFakeTerminalService();

		InstallFakeServices({ TaskService, Terminal });

		InstallTaskServiceBootstrap();

		const { Task } = CreateFakeTask();

		TaskService.Emit(MakeTaskEvent(Task, "end", { terminalId: 1 }));

		await Flush(8);

		const Completed = Dispatched.filter(
			(Event) => Event.Type === "cel:task:completed",
		);

		expect(Completed.length).toBe(1);

		expect(Completed[0].Detail).toMatchObject({
			id: 0,

			name: "Scratch: run all tests",

			state: "ended",

			taskId: "scratch.run-all.tests",
		});
	});

	it("releases ProblemMatcherRegistry.readyPromise when extension points never fire", async () => {
		vi.useFakeTimers();

		const Original = new Promise<void>(() => {
			/* never resolves: the problemMatchers extension-point handler never runs */
		});

		const ProblemMatcherRegistry: any = {
			onReady() {
				return this.readyPromise;
			},

			readyPromise: Original,
		};

		const { Service: TaskService } = CreateFakeTaskService();

		// A workspace-task promise cached against the old pending gate must be
		// dropped so the next `getWorkspaceTasks()` recomputes.
		TaskService._workspaceTasksPromise = Promise.resolve("stale");

		const Terminal = CreateFakeTerminalService();

		InstallFakeServices({ ProblemMatcherRegistry, TaskService, Terminal });

		InstallTaskServiceBootstrap();

		expect(
			ProblemMatcherRegistry.__CEL_PROBLEM_MATCHER_READY_RELEASED__,
		).toBe(true);

		expect(ProblemMatcherRegistry.readyPromise).not.toBe(Original);

		expect(TaskService._workspaceTasksPromise).toBeUndefined();

		let Settled = false;

		ProblemMatcherRegistry.onReady().then(() => {
			Settled = true;
		});

		await vi.advanceTimersByTimeAsync(1499);

		expect(Settled).toBe(false);

		await vi.advanceTimersByTimeAsync(1);

		expect(Settled).toBe(true);

		await expect(
			Promise.resolve(ProblemMatcherRegistry.onReady()),
		).resolves.toBeUndefined();

		// A second bootstrap must not wrap the already-released gate again.
		const Released = ProblemMatcherRegistry.readyPromise;

		InstallTaskServiceBootstrap();

		expect(ProblemMatcherRegistry.readyPromise).toBe(Released);
	});

	it("lets an early ProblemMatcherRegistry.readyPromise resolution win the race", async () => {
		vi.useFakeTimers();

		let ResolveReady: (() => void) | undefined;

		const ProblemMatcherRegistry: any = {
			onReady() {
				return this.readyPromise;
			},

			readyPromise: new Promise<void>((Resolve) => {
				ResolveReady = Resolve;
			}),
		};

		const { Service: TaskService } = CreateFakeTaskService();

		const Terminal = CreateFakeTerminalService();

		InstallFakeServices({ ProblemMatcherRegistry, TaskService, Terminal });

		InstallTaskServiceBootstrap();

		let Settled = false;

		ProblemMatcherRegistry.readyPromise.then(() => {
			Settled = true;
		});

		await vi.advanceTimersByTimeAsync(100);

		expect(Settled).toBe(false);

		ResolveReady?.();

		await vi.advanceTimersByTimeAsync(0);

		expect(Settled).toBe(true);
	});
});
