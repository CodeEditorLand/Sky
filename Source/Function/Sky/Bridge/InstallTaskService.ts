/**
 * # Sky/Source/Function/Sky/Bridge/InstallTaskService.ts: workbench ITaskService bootstrap and task launch adapter
 *
 * @module Sky/Bridge/InstallTaskService
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: installs the workbench task-service bootstrap and returns immediately; `Dependencies.Register` is accepted for signature parity with the other bridge installers.
 * - The workbench `ITaskService` resolved by Rest `CELExposeAccessor` is the real VS Code task service, but its extension-host bootstrap never reaches it: Cocoon's `ExtHostTask` calls `MainThreadTask.$registerTaskSystem("file", ...)` and `$registerSupportedExecutions(true, true, true)`, and Mountain's `Track/Effect/CreateEffectForRequest/Task/CreateEffect.rs` stores those values in `ApplicationState.Feature.MainThread.Services` without forwarding them to the workbench. Without them `hasTaskSystemInfo` stays false (`getWorkspaceTasks()` waits forever on `_whenTaskSystemReady`, so `Tasks: Run Task` closes the palette without a picker), `shellExecutionSupported`/`processExecutionSupported` stay false (`_jsonTasksSupported` is false, so `.vscode/tasks.json` custom tasks are dropped; `TaskExecutionSupportedContext` is false, so `Tasks: Run Test Task`/build/test commands are not listed in the palette).
 * - `InstallTaskServiceBootstrap()` therefore calls `TaskService.registerSupportedExecutions(true, true, true)` and `TaskService.registerTaskSystem("file", { platform, uriProvider, resolveVariables, findExecutable, context })` once per service instance. `platform` is the numeric `Platform` enum value (`win32` -> 3 Windows, `darwin` -> 1 Mac, else 2 Linux) because `ITaskSystemInfo.platform` is `Platform`, not the string `process.platform`. `resolveVariables` and `findExecutable` forward through the existing `cocoon:request` reverse routes `$resolveVariables` / `$findExecutable` (Cocoon `LowFrequencyCallbackRequestRoutes` -> `ExtHostTask`), falling back to the exposed `IConfigurationResolverService.resolveWithInteraction` for variables when Cocoon is unavailable; a failed lookup returns `undefined` instead of throwing.
 * - `TaskService._runTaskCommand` returns immediately while `_tasksReconnected` is false. That flag is normally set from `Terminal.whenConnected`; when the terminal service never completes its reconnect (the blank-terminal condition) the command is a silent no-op. The bootstrap schedules a 1500 ms fallback that sets `_tasksReconnected = true` and fires `_onDidReconnectToTasks` only if the flag is still false, so a normal terminal reconnect is unaffected and the picker opens either way.
 * - `Terminal.createTerminal` is wrapped once: VS Code's `IShellLaunchConfig` carries `executable` / `args` / `cwd`, while Mountain's `localPty:createProcess` -> `TerminalStateDTO::Create` reads `shellPath` / `shellArgs` / `cwd`. Without translation Mountain ignores the executable and argument list and spawns the default shell with no command, so a task terminal would never run its command line. The wrapper copies `executable` -> `shellPath` and `args` -> `shellArgs` (arrays copied; a Windows joined string is split quote-aware into argv tokens), leaving `customPtyImplementation`, extension terminals and already-adapted configs untouched. It never mutates the caller's object.
 * - Re-runs are idempotent: flags live on the service / terminal instances (`__CEL_TASK_BOOTSTRAP__`, `__CEL_TASK_LAUNCH_ADAPTED__`, `__CEL_TASK_RECONNECT_SCHEDULED__`), and installation retries until `__CEL_SERVICES__` is published (immediate, `cel:services-ready`, and a bounded 500 ms timer).
 * - `MUST NOT` throw: every service access, wrapper and reverse request is guarded; a missing service leaves the bridge untouched for the next retry.
 *
 * ## Limits
 *
 * - Workbench-started tasks are still not reported to Mountain/Cocoon: `ITaskService.onDidStateChange` is not forwarded to `ExtHostTaskService$onDidStartTask` / `$onDidEndTask` (Mountain has no task-state route for tasks the workbench's `TerminalTaskSystem` runs itself). `vscode.tasks.onDidStartTask` / `onDidEndTask` for JSON tasks therefore stay silent; `Tasks: Run Task`, task terminals, output and exit status work.
 * - Process tasks are launched by VS Code's `TerminalTaskSystem` as a terminal child process (through `shellLaunchConfig.executable` / `args`), not through Mountain's `Task.Execute`; `dependsOn` and problem matchers run in the workbench as usual, but Mountain's task registry and `sky://task/completed` do not see them.
 * - The quote-aware string splitter is best-effort for Windows command lines; array args pass through unchanged. Configs that already carry `shellPath` / `shellArgs` keep their explicit values, and task-specific `env` is not forwarded (Mountain's `TerminalStateDTO::Create` ignores `env`).
 * - The reconnect fallback assumes the task service's `_tasksReconnected` / `_onDidReconnectToTasks` fields exist on the built `AbstractTaskService`; when renamed they are absent and the fallback is a no-op.
 */

import { HostInvoke } from "../../Polyfill/Host.js";

/** Workbench services bag shape used by this installer. */
type ServicesBag = Record<string, any>;

/** Sends one `cocoon:request` through Mountain's generic reverse bridge; resolves `undefined` on failure. */
const CocoonRequest = async (
	Method: string,

	Payload: unknown,
): Promise<any> => {
	try {
		const Call = HostInvoke();

		if (typeof Call !== "function") return undefined;

		return await Call("MountainIPCInvoke", {
			method: "cocoon:request",

			params: [Method, Payload],
		});
	} catch {
		return undefined;
	}
};

/** Numeric VS Code `Platform` enum: Web=0, Mac=1, Linux=2, Windows=3. */
const PlatformOf = (): number => {
	try {
		const Proc = (globalThis as any).process;

		if (Proc && typeof Proc.platform === "string") {
			if (Proc.platform === "win32") return 3;

			if (Proc.platform === "darwin") return 1;

			return 2;
		}
	} catch {
		/* process may be absent in the WebView */
	}

	try {
		const Nav: any = (globalThis as any).navigator;

		const Hint = `${Nav?.userAgentData?.platform ?? ""} ${Nav?.platform ?? ""} ${Nav?.userAgent ?? ""}`;

		if (/win/i.test(Hint)) return 3;

		if (/mac|darwin/i.test(Hint)) return 1;

		return 2;
	} catch {
		return 2;
	}
};

/** Splits a Windows joined shell-argument string into argv tokens, keeping quoted spans intact. */
const SplitCommandLine = (Line: string): string[] => {
	const Args: string[] = [];

	let Current = "";

	let Quote: string | null = null;

	let HasToken = false;

	for (let Index = 0; Index < Line.length; Index += 1) {
		const Char = Line[Index];

		if (Quote !== null) {
			if (Char === Quote) {
				Quote = null;
			} else if (
				Char === "\\" &&
				Quote === '"' &&
				Index + 1 < Line.length &&
				(Line[Index + 1] === '"' || Line[Index + 1] === "\\")
			) {
				Index += 1;

				Current += Line[Index];
			} else {
				Current += Char;
			}

			HasToken = true;

			continue;
		}

		if (Char === '"' || Char === "'") {
			Quote = Char;

			HasToken = true;

			continue;
		}

		if (/\s/.test(Char)) {
			if (HasToken) {
				Args.push(Current);

				Current = "";

				HasToken = false;
			}

			continue;
		}

		Current += Char;

		HasToken = true;
	}

	if (HasToken) Args.push(Current);

	return Args;
};

/**
 * Copies VS Code `IShellLaunchConfig` executable/args into the `shellPath`/`shellArgs`
 * keys Mountain's `TerminalStateDTO::Create` reads. Returns the original object when
 * nothing needs adapting.
 */
const AdaptShellLaunchConfig = (Config: any): any => {
	if (!Config || typeof Config !== "object" || Array.isArray(Config)) {
		return Config;
	}

	if (Config.customPtyImplementation) return Config;

	const NeedsPath =
		(typeof Config.shellPath !== "string" ||
			Config.shellPath.length === 0) &&
		typeof Config.executable === "string" &&
		Config.executable.length > 0;

	const NeedsArgs =
		Config.shellArgs === undefined && Config.args !== undefined;

	if (!NeedsPath && !NeedsArgs) return Config;

	const Adapted = { ...Config };

	if (NeedsPath) Adapted.shellPath = Config.executable;

	if (NeedsArgs) {
		if (Array.isArray(Config.args)) {
			Adapted.shellArgs = Config.args.filter(
				(Each: unknown) => typeof Each === "string",
			);
		} else if (typeof Config.args === "string") {
			Adapted.shellArgs = SplitCommandLine(Config.args);
		}
	}

	return Adapted;
};

/** Wraps `ITerminalService.createTerminal` once so workbench launch configs reach Mountain's PTY create. */
const WrapTerminalCreate = (TerminalSvc: any): void => {
	try {
		if (!TerminalSvc || typeof TerminalSvc.createTerminal !== "function") {
			return;
		}

		if (TerminalSvc.__CEL_TASK_LAUNCH_ADAPTED__) return;

		const Original = TerminalSvc.createTerminal;

		TerminalSvc.createTerminal = function (Options?: any) {
			try {
				const Config = Options?.config;

				if (Config && typeof Config === "object") {
					const Adapted = AdaptShellLaunchConfig(Config);

					if (Adapted !== Config) {
						return Original.call(this, {
							...Options,

							config: Adapted,
						});
					}
				}
			} catch {
				/* fall through to the original call */
			}

			return Original.call(this, Options);
		};

		TerminalSvc.__CEL_TASK_LAUNCH_ADAPTED__ = true;
	} catch {
		/* swallow */
	}
};

/** Builds the `ITaskSystemInfo` the workbench task service needs for JSON task parsing and variable resolution. */
const BuildTaskSystemInfo = (Services: ServicesBag): any => ({
	context: undefined,

	findExecutable: async (
		Command: string,

		Cwd?: string,

		Paths?: string[],
	): Promise<string | undefined> => {
		try {
			const Reply = await CocoonRequest("$findExecutable", [
				Command,
				Cwd,
				Paths,
			]);

			if (typeof Reply === "string" && Reply.length > 0) return Reply;
		} catch {
			/* swallow */
		}

		return undefined;
	},

	platform: PlatformOf(),

	resolveVariables: async (
		WorkspaceFolder: any,

		ToResolve: any,

		Target?: unknown,
	): Promise<
		| { process?: string; variables: globalThis.Map<string, string> }
		| undefined
	> => {
		try {
			const Uri = WorkspaceFolder?.uri;

			const UriJSON =
				typeof Uri?.toJSON === "function" ? Uri.toJSON() : Uri;

			const Variables = Array.from(
				ToResolve?.variables ?? [],
			) as string[];

			const Reply = await CocoonRequest("$resolveVariables", [
				UriJSON,

				{
					process: ToResolve?.process,
					variables: Variables,
				},
			]);

			if (Reply && typeof Reply === "object") {
				const Resolved = new globalThis.Map<string, string>();

				const Raw =
					Reply.variables && typeof Reply.variables === "object"
						? Reply.variables
						: {};

				for (const Key of Object.keys(Raw)) {
					// `VariableResolver` and `_findUnresolvedVariables` look up
					// variable names without the `${...}` wrapper.
					const Name =
						Key.startsWith("${") && Key.endsWith("}")
							? Key.slice(2, -1)
							: Key;

					Resolved.set(Name, String(Raw[Key] ?? ""));
				}

				// Resolve any variable the ext host left as its own placeholder
				// (for example `${input:...}`) through the workbench resolver.
				const Unresolved = Variables.filter((Variable) => {
					const Name =
						Variable.startsWith("${") && Variable.endsWith("}")
							? Variable.slice(2, -1)
							: Variable;

					const Value = Resolved.get(Name);

					return Value === undefined || Value === Variable;
				});

				if (Unresolved.length > 0) {
					try {
						const Resolver = Services?.ConfigurationResolver;

						if (
							typeof Resolver?.resolveWithInteraction ===
								"function" &&
							WorkspaceFolder
						) {
							const Extra =
								await Resolver.resolveWithInteraction(
									WorkspaceFolder,

									Unresolved,

									"tasks",

									undefined,

									Target,
								);

							if (Extra && typeof Extra.forEach === "function") {
								Extra.forEach((Value: any, Key: string) => {
									Resolved.set(Key, String(Value ?? ""));
								});
							}
						}
					} catch {
						/* swallow */
					}
				}

				return {
					process:
						typeof Reply.process === "string"
							? Reply.process
							: undefined,

					variables: Resolved,
				};
			}
		} catch {
			/* swallow */
		}

		try {
			const Resolver = Services?.ConfigurationResolver;

			if (
				typeof Resolver?.resolveWithInteraction === "function" &&
				WorkspaceFolder
			) {
				const Variables = Array.from(
					ToResolve?.variables ?? [],
				) as string[];

				const Resolved = await Resolver.resolveWithInteraction(
					WorkspaceFolder,

					Variables,

					"tasks",

					undefined,

					Target,
				);

				if (Resolved && typeof Resolved.forEach === "function") {
					const Mapped = new globalThis.Map<string, string>();

					Resolved.forEach((Value: any, Key: string) => {
						const Name =
							Key.startsWith("${") && Key.endsWith("}")
								? Key.slice(2, -1)
								: Key;

						Mapped.set(Name, String(Value ?? ""));
					});

					return { process: undefined, variables: Mapped };
				}
			}
		} catch {
			/* swallow */
		}

		return undefined;
	},

	uriProvider: (Path: string) => {
		try {
			const URI = Services?.URI;

			if (typeof URI?.file === "function") return URI.file(Path);

			if (typeof URI?.from === "function") {
				return URI.from({ scheme: "file", path: Path });
			}
		} catch {
			/* swallow */
		}

		return Path;
	},
});

/** Sets `_tasksReconnected` when the terminal service never completed its reconnect. */
const ForceTaskReconnected = (TaskSvc: any): void => {
	try {
		if (
			TaskSvc?.isReconnected === true ||
			TaskSvc?._tasksReconnected === true
		) {
			return;
		}

		TaskSvc._tasksReconnected = true;

		try {
			TaskSvc._onDidReconnectToTasks?.fire?.();
		} catch {
			/* swallow */
		}
	} catch {
		/* swallow */
	}
};

/** Schedules the bounded `_tasksReconnected` fallback once per task service. */
const ScheduleTaskReconnectFallback = (TaskSvc: any): void => {
	try {
		if (!TaskSvc || TaskSvc.__CEL_TASK_RECONNECT_SCHEDULED__) return;

		TaskSvc.__CEL_TASK_RECONNECT_SCHEDULED__ = true;

		setTimeout(() => ForceTaskReconnected(TaskSvc), 1500);
	} catch {
		/* swallow */
	}
};

/** Installs the task-service bootstrap and terminal launch adapter; returns whether the services were present. */
export const InstallTaskServiceBootstrap = (): boolean => {
	try {
		const Services: any = (globalThis as any).__CEL_SERVICES__;

		const TaskSvc = Services?.TaskService ?? Services?.Tasks;

		if (!TaskSvc) return false;

		const TerminalSvc = Services?.Terminal;

		WrapTerminalCreate(TerminalSvc);

		if (!TaskSvc.__CEL_TASK_BOOTSTRAP__) {
			TaskSvc.__CEL_TASK_BOOTSTRAP__ = true;

			try {
				TaskSvc.registerSupportedExecutions?.(true, true, true);
			} catch {
				/* swallow */
			}

			try {
				TaskSvc.registerTaskSystem?.(
					"file",

					BuildTaskSystemInfo(Services),
				);
			} catch {
				/* swallow */
			}
		}

		ScheduleTaskReconnectFallback(TaskSvc);

		return true;
	} catch {
		return false;
	}
};

/** Retries the bootstrap until `__CEL_SERVICES__` is published. */
export default async (_Dependencies?: {
	Register?: unknown;
}): Promise<void> => {
	let Installed = false;

	let Attempts = 0;

	const TryInstall = (): boolean => {
		if (Installed) return true;

		if (InstallTaskServiceBootstrap()) {
			Installed = true;

			return true;
		}

		return false;
	};

	if (TryInstall()) return;

	const Retry = (): void => {
		if (Installed || Attempts >= 20) return;

		Attempts += 1;

		if (!TryInstall()) {
			setTimeout(Retry, 500);
		}
	};

	try {
		window.addEventListener("cel:services-ready", () => {
			TryInstall();
		});
	} catch {
		/* swallow - no window in a worker */
	}

	setTimeout(Retry, 500);
};
