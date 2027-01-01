/**
 * # Sky/Source/Function/Sky/Bridge/InstallTaskService.ts: workbench ITaskService bootstrap, task launch adapter and lifecycle forwarder
 *
 * @module Sky/Bridge/InstallTaskService
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: installs the workbench task-service bootstrap and returns immediately; `Dependencies.Register` is accepted for signature parity with the other bridge installers.
 * - The workbench `ITaskService` resolved by Rest `CELExposeAccessor` is the real VS Code task service. In non-native shells (`SkyTaskAdapter.NativeExtensionHostOwns()` false) the ext host's `$registerTaskSystem("file", ...)` / `$registerSupportedExecutions(true, true, true)` calls are captured by Cocoon and stored in `ApplicationState.Feature.MainThread.Services` without reaching the workbench, so the bootstrap registers them itself, making `hasTaskSystemInfo` / `shellExecutionSupported` / `processExecutionSupported` true so `.vscode/tasks.json` tasks and `Tasks: Run Task` / `Run Test Task` work. In native extension-host RPC mode stock `MainThreadTask` receives the raw ext-host frames through the raw relay and registers them with the workbench task service itself; the bootstrap therefore registers them only in non-native shells while keeping the terminal launch adapter and the problem-matcher ready release in every mode.
 * - `InstallTaskServiceBootstrap()` therefore calls `TaskService.registerSupportedExecutions(true, true, true)` and `TaskService.registerTaskSystem("file", { platform, uriProvider, resolveVariables, findExecutable, context })` once per service instance. `platform` is the numeric `Platform` enum value (`win32` -> 3 Windows, `darwin` -> 1 Mac, else 2 Linux) because `ITaskSystemInfo.platform` is `Platform`, not the string `process.platform`. The numeric values are kept local instead of statically importing upstream `vs/base/common/platform.js`: Sky's non-bundled Vite build externalizes `@codeeditorland/rest/` specifiers, so a static Rest import would remain a bare browser specifier and fail this whole installer chunk at module evaluation (taking the task bootstrap and decorations down with it). `resolveVariables` and `findExecutable` forward through the existing `cocoon:request` reverse routes `$resolveVariables` / `$findExecutable` (Cocoon `LowFrequencyCallbackRequestRoutes` -> `ExtHostTask`), falling back to the exposed `IConfigurationResolverService.resolveWithInteraction` for variables when Cocoon is unavailable; a failed lookup returns `undefined` instead of throwing.
 * - `TaskService._runTaskCommand` returns immediately while `_tasksReconnected` is false. Stock `AbstractTaskService` owns that flag: it sets `_tasksReconnected` and fires `_onDidReconnectToTasks` when `Terminal.whenConnected` settles, which Mountain's `localPty:getTerminalLayoutInfo` / `localPty:getPerformanceMarks` handlers complete. The installer does not mutate `_tasksReconnected` or fire `_onDidReconnectToTasks`.
 * - Problem-matcher ready gate (explicit typed Disabled cell): `AbstractTaskService` awaits `ProblemMatcherRegistry.onReady()` in `getWorkspaceTasks()` (`_computeWorkspaceFolderTasks`), `_executeTask()` and `_reRunTaskCommand()`. Stock `ProblemMatcherRegistryImpl` / `ProblemPatternRegistryImpl` (`vs/workbench/contrib/tasks/common/problemMatcher.ts:1458,1891`) resolve their `readyPromise` only from the `problemMatchers` / `problemPatterns` extension-point handlers. The Land workbench renderer never calls those handlers: the extension-point registry delivers handlers only to the `null` default (`ExtensionsRegistry` users stay `null`), and all renderer `contributes.*` sections reach the stock extension points through the Rest-built workbench chunks rather than a renderer-side extension-point pass. The cell is therefore typed Disabled: extension-contributed problem matchers/patterns are unavailable in the Land workbench (restore by running the stock extension-point handler pass in the renderer, then deleting the release below with the timer). `ReleaseProblemMatcherReady` replaces `readyPromise` with a race of the original promise and a 1500 ms timeout, so task listing, picker and execution proceed with the built-in matchers; if extension-point processing starts working the original promise still wins when it settles first. Because `getWorkspaceTasks()` caches `_workspaceTasksPromise`, the bootstrap also clears `TaskService._workspaceTasksPromise` when it releases the gate so a promise cached against the old pending `readyPromise` is recomputed. The registry comes from `__CEL_SERVICES__.ProblemMatcherRegistry` (exposed by `CELExposeAccessor`) or, when the packaged accessor predates that exposure, from a runtime `import()` of the already-loaded workbench module at `<origin>/Static/Application/vs/workbench/contrib/tasks/common/problemMatcher.js`; `__CEL_TASK_MATCHER_STATE__` records `{ source: "exposed"|"imported"|"missing", released, cacheCleared }`.
 * - `Terminal.createTerminal` is wrapped once: VS Code's `IShellLaunchConfig` carries `executable` / `args` / `cwd` / `env`, while Mountain's `localPty:createProcess` -> `TerminalStateDTO::Create` reads `shellPath` / `shellArgs` / `cwd` / `env`. Without translation Mountain ignores the executable and argument list and spawns the default shell with no command, so a task terminal would never run its command line. The wrapper copies `executable` -> `shellPath`, `args` -> `shellArgs` (arrays copied; a Windows joined string is split quote-aware into argv tokens), normalizes a URI `cwd` to its `fsPath` string and normalizes `env` to a string map (`null`/`undefined` entries dropped) so the task command, working directory and environment reach Mountain's create payload, leaving `customPtyImplementation`, extension terminals and already-adapted configs untouched. It never mutates the caller's object. Because `__CEL_SERVICES__.Terminal` is VS Code's delayed-service `Proxy` (`InstantiationService`), whose `get` caches `obj[key].bind(obj)` on its target and whose `set` writes the underlying instance, the wrapper first deletes the cached `createTerminal` entry from the proxy target and then assigns the wrapper through `set`; without that, reads keep returning the cached bound original and the adapter is inert.
 * - Task lifecycle: `ITaskService.onDidStateChange` is subscribed once. `Start` sends `cocoon:notify` `ExtHostTaskService$onDidStartTask` with `[executionDTO, terminalId, definitionDTO]` (three elements so Cocoon's `startId` defaults to the execution id), `ProcessStarted` -> `$onDidStartTaskProcess` `{ id, processId }`, `ProcessEnded` -> `$onDidEndTaskProcess` `{ id, exitCode }`, `End`/`Terminated` (deduplicated per task+terminal) -> `$onDidEndTask` `[executionDTO]` plus a `sky://task/completed` Tauri event (`plugin:event|emit` `{ exitCode, id: 0, name, state: "ended", taskId }`), and `ProblemMatcherStarted`/`ProblemMatcherEnded`/`ProblemMatcherFoundErrors` -> `$onDidStartTaskProblemMatchers` / `$onDidEndTaskProblemMatchers`. The execution/task DTOs mirror vanilla `MainThreadTask` (`TaskDTO.from`: `_id`, `name`, `definition`, `source`, runtime `execution`, `presentationOptions`, `isBackground`, `problemMatchers`, `hasDefinedMatchers`, `runOptions`, `group`, `detail`) so Cocoon's `ExtHostTask.$onDidStartTask` revives a valid `vscode.Task` and fires `vscode.tasks.onDidStartTask` / `onDidEndTask` / process and problem-matcher events. `sky://task/completed` is emitted from the renderer through Tauri's event plugin (the capability grants `core:event:allow-emit`), so Sky's own `sky://task/completed` listener (`InstallDeadChannelListeners`) relays `cel:task:completed` exactly once; when Tauri emit is unavailable or rejects, the bridge relays `cel:task:completed` directly instead.
 * - Custom-execution provider tasks mirror vanilla `MainThreadTask`: `CustomExecutionAccepted` (or `Start` for a task whose runtime is `CustomExecution`) reserves one start per workbench task, sends `ExtHostTaskService$onWillStartTask` with `[taskId, startId]`, and passes that `startId` as the fourth `$onDidStartTask` argument; `CustomExecutionFinished`/`End`/`Terminated` ends the reservation through `$onDidEndTask` `[executionDTO, startId]` (once per run). JSON shell/process tasks keep the three-argument start and execution-id end shape.
 * - Re-runs are idempotent: flags live on the service / terminal instances (`__CEL_TASK_BOOTSTRAP__`, `__CEL_TASK_LAUNCH_ADAPTED__`), and installation retries through the shared keyed retry queue until `__CEL_SERVICES__` is published (immediate, ready events, and a bounded 500 ms timer).
 * - `MUST NOT` throw: every service access, wrapper and reverse request is guarded; a missing service leaves the bridge untouched for the next retry.
 *
 * ## Limits
 *
 * - Workbench-started tasks are reported to Cocoon through the existing `ExtHostTaskService$onDid*` reverse routes, but Mountain's own task registry (`ApplicationState.Feature.Tasks`) is not updated: Mountain has no route that records a renderer-started task, so `tasks:taskExecutions` / `Task.Fetch` state and Mountain's `Task.Terminate` do not include workbench-run tasks. `sky://task/completed` is a renderer-emitted Tauri event, not a Mountain-originated one (no Mountain state is removed by it).
 * - Process tasks are launched by VS Code's `TerminalTaskSystem` as a terminal child process (through `shellLaunchConfig.executable` / `args`), not through Mountain's `Task.Execute`; `dependsOn` and problem matchers run in the workbench as usual, and their start/end events are forwarded, but Mountain's task registry does not see them.
 * - The `terminalId` forwarded to Cocoon is the workbench terminal instance id; the task terminal is created by the workbench rather than through the ext host's `createTerminal`, so Cocoon's `vscode.tasks.onDidStartTask` event carries `execution.terminal === undefined` (the ext host's terminal map does not know the instance id).
 * - Task-specific `env` is normalized and included in the adapted launch config, but Mountain's `TerminalStateDTO::Create` currently leaves `EnvironmentVariables: None` and `ImplTerminalProvider` never applies `TerminalState.EnvironmentVariables` to `MergedEnvironment`, so the map only takes effect once Mountain parses/applies `OptionsValue.env` (a Mountain-side change outside Sky's scope).
 * - The quote-aware string splitter is best-effort for Windows command lines; array args pass through unchanged. Configs that already carry `shellPath` / `shellArgs` keep their explicit values.
 * - The bootstrap's `registerSupportedExecutions` / `registerTaskSystem` calls are skipped under native extension-host RPC because stock `MainThreadTask` receives the ext host's own registration frames; non-native shells still rely on the Sky bootstrap.
 * - Extension-contributed problem matchers/patterns are a typed Disabled cell in the Land workbench: the stock `problemMatchers` / `problemPatterns` extension-point handlers never run, so only the built-in defaults in `ProblemMatcherRegistry` / `ProblemPatternRegistry` are present and the `problemMatchers` / `problemPatterns` rows of `CONTRIBUTION_SECTIONS` are `Route=Stock` (they reach the stock extension point only; no typed row family). Releasing `readyPromise` does not fabricate contributions; it only lets the task paths proceed with the built-in matchers.
 * - `getWorkspaceTasks()` keeps the vanilla VS Code `Map<string, IWorkspaceFolderTaskResult>` shape: keys are workspace-folder URI strings plus `USER_TASKS_GROUP_KEY` (`settings` for user tasks), and each value is `{ workspaceFolder, set: { tasks }, configurations: { byIdentifier }, hasErrors }`. Labels live on `value.set.tasks[i]._label` / `configurationProperties.name` (and on `value.configurations.byIdentifier` entries), never on the map value itself; `tasks()` / `getKnownTasks()` return the flattened labeled `Task[]`.
 */

import { ResolveOperationClass } from "@codeeditorland/common/Generated/DecisionPolicy/DecisionPolicy.js";
import {
	ScheduleTimeout,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";
import { MintUUID } from "@codeeditorland/common/Target/Function/Identity.js";
import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";
import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import { SkyTaskAdapter } from "../../../Generated/Bridge/SkyBridgeAdapters/Task.js";
import { HostInvoke } from "../../Polyfill/Host.js";
import { TauriInvoke } from "../../Polyfill/Tauri.js";
import { Relay } from "./Relay.js";
import { CreateKeyedRetryQueue } from "./ServiceReadiness.js";
import { CelServiceKey, ReadCelService } from "./Services.Registry.js";
import { ExtractURIComponents } from "./URI.js";

/** Workbench services bag shape used by this installer. */
type ServicesBag = Record<string, any>;

/**
 * Sends one `cocoon:request` through Mountain's generic reverse bridge; resolves `undefined` on failure.
 *
 * Stock `MainThreadTask` receives raw ext-host task frames and owns
 * task-provider registration and custom-execution callbacks. Sky keeps the
 * workbench bootstrap/launch adapter for workbench-started tasks, but must not
 * forward a second custom-execution/lifecycle notification to Cocoon. The
 * yield decision is the generated `SkyTaskAdapter.NativeExtensionHostOwns()`
 * policy consequence of the ownership rows (runtime native-RPC gate;
 * non-native shells keep the Sky custom-execution path).
 */

const CocoonRequest = async (
	Method: string,

	Payload: unknown,
): Promise<any> => {
	try {
		const Call = HostInvoke();

		if (typeof Call !== "function") return undefined;

		return await Call("MountainIPCInvoke", {
			method: Channel.CocoonRequest,

			params: [Method, Payload],
		});
	} catch (Failure) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			Failure instanceof Error ? Failure.message : String(Failure),

			{
				FailureName:
					Failure instanceof Error ? Failure.name : typeof Failure,
				Method,
				Source: "InstallTaskService.ts:CocoonRequest",
			},
		);

		return undefined;
	}
};

/** Sends one `cocoon:notify` through Mountain's generic reverse bridge; fire-and-forget. */
const CocoonNotify = (Method: string, Payload: unknown): void => {
	try {
		const Call = HostInvoke();

		if (typeof Call !== "function") return;

		const Result = Call("MountainIPCInvoke", {
			method: Channel.CocoonNotify,

			params: [Method, Payload],
		}) as
			| { catch?: (Handler: (Failure?: unknown) => unknown) => unknown }
			| undefined;

		Result?.catch?.((Failure?: unknown) => {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				Failure instanceof Error ? Failure.message : String(Failure),

				{
					FailureName:
						Failure instanceof Error
							? Failure.name
							: typeof Failure,
					Method,
					Source: "InstallTaskService.ts:CocoonNotify",
				},
			);
		});
	} catch (Failure) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			Failure instanceof Error ? Failure.message : String(Failure),

			{
				FailureName:
					Failure instanceof Error ? Failure.name : typeof Failure,
				Method,
				Source: "InstallTaskService.ts:CocoonNotify",
			},
		);
	}
};

/**
 * Numeric VS Code `Platform` enum: Web=0, Mac=1, Linux=2, Windows=3.
 *
 * Kept numeric on purpose: a static import of upstream `platform.js` from
 * `@codeeditorland/rest/...` is externalized by Sky's non-bundled Vite build and
 * survives as a bare browser specifier, so this chunk would never evaluate.
 */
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
		const Char = Line.charAt(Index);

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

/** Normalizes a `IShellLaunchConfig.env` map to string values, dropping unset entries. */
const NormalizeEnvironment = (Env: any): Record<string, string> | undefined => {
	if (!Env || typeof Env !== "object" || Array.isArray(Env)) return undefined;

	const Result: Record<string, string> = {};

	for (const Key of Object.keys(Env)) {
		const Value = Env[Key];

		if (Value === null || Value === undefined) continue;

		Result[Key] = typeof Value === "string" ? Value : String(Value);
	}

	return Result;
};

/**
 * Copies VS Code `IShellLaunchConfig` executable/args/env into the `shellPath`/
 * `shellArgs`/`env` keys Mountain's `TerminalStateDTO::Create` reads. Returns the
 * original object when nothing needs adapting.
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

	const NeedsEnv = Config.env !== undefined && Config.env !== null;

	const RawCWD = Config.cwd;

	const CWDPath =
		typeof RawCWD === "string"
			? undefined
			: RawCWD && typeof RawCWD === "object"
				? typeof RawCWD.fsPath === "string" && RawCWD.fsPath.length > 0
					? RawCWD.fsPath
					: typeof RawCWD.path === "string" && RawCWD.path.length > 0
						? RawCWD.path
						: undefined
				: undefined;

	const NeedsCWD = typeof CWDPath === "string" && CWDPath.length > 0;

	if (!NeedsPath && !NeedsArgs && !NeedsEnv && !NeedsCWD) return Config;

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

	if (NeedsEnv) {
		const Normalized = NormalizeEnvironment(Config.env);

		if (Normalized) Adapted.env = Normalized;
	}

	if (NeedsCWD) Adapted.cwd = CWDPath;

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

		const Wrapped = function (this: any, Options?: any) {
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

		// Delayed-service proxies cache bound methods on their target on first
		// read and forward `set` to the real instance. Drop the cached entry so
		// the next read binds `Wrapped` instead of the original bound method.
		try {
			delete TerminalSvc.createTerminal;
		} catch {
			/* swallow */
		}

		TerminalSvc.createTerminal = Wrapped;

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

		CWD?: string,

		Paths?: string[],
	): Promise<string | undefined> => {
		try {
			const Reply = await CocoonRequest("$findExecutable", [
				Command,

				CWD,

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
			const URI = WorkspaceFolder?.uri;

			const URIJSON =
				typeof URI?.toJSON === "function" ? URI.toJSON() : URI;

			const Variables = Array.from(
				ToResolve?.variables ?? [],
			) as string[];

			const Reply = await CocoonRequest("$resolveVariables", [
				URIJSON,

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
					const Value = Resolved.get(
						Variable.startsWith("${") && Variable.endsWith("}")
							? Variable.slice(2, -1)
							: Variable,
					);

					return Value === undefined || Value === Variable;
				});

				if (Unresolved.length > 0) {
					try {
						const Resolver = ReadCelService<any>(
							CelServiceKey.ConfigurationResolver,

							Services,
						);

						if (
							typeof Resolver?.resolveWithInteraction ===
								"function" &&
							WorkspaceFolder
						) {
							const Extra = await Resolver.resolveWithInteraction(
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
			const Resolver = ReadCelService<any>(
				CelServiceKey.ConfigurationResolver,

				Services,
			);

			if (
				typeof Resolver?.resolveWithInteraction === "function" &&
				WorkspaceFolder
			) {
				const Resolved = await Resolver.resolveWithInteraction(
					WorkspaceFolder,

					Array.from(ToResolve?.variables ?? []) as string[],

					"tasks",

					undefined,

					Target,
				);

				if (Resolved && typeof Resolved.forEach === "function") {
					const Mapped = new globalThis.Map<string, string>();

					Resolved.forEach((Value: any, Key: string) => {
						Mapped.set(
							Key.startsWith("${") && Key.endsWith("}")
								? Key.slice(2, -1)
								: Key,

							String(Value ?? ""),
						);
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
			const URI = ReadCelService<any>(CelServiceKey.URI, Services);

			if (typeof URI?.file === "function") return URI.file(Path);

			if (typeof URI?.from === "function") {
				return URI.from({ path: Path, scheme: "file" });
			}
		} catch {
			/* swallow */
		}

		return Path;
	},
});

/** Mirrors `TaskDefinitionDTO.from`: the task identifier without `_key`, always carrying `type`. */
const TaskDefinitionOf = (Task: any): any => {
	const Definition: any = {};

	try {
		const Raw =
			typeof Task?.getDefinition === "function"
				? Task.getDefinition(true)
				: undefined;

		if (Raw && typeof Raw === "object") {
			for (const Key of Object.keys(Raw)) {
				if (Key === "_key") continue;

				Definition[Key] = Raw[Key];
			}
		}
	} catch {
		/* swallow */
	}

	if (typeof Definition.type !== "string" || Definition.type.length === 0) {
		const Type = Task?.type;

		Definition.type =
			typeof Type === "string" &&
			Type.length > 0 &&
			Type !== "$customized"
				? Type
				: "shell";
	}

	return Definition;
};

/** Mirrors `TaskSourceDTO.from`; workspace/user JSON tasks resolve to a scope the ext host accepts. */
const TaskSourceOf = (Task: any): any => {
	const Source = Task?._source ?? {};

	const Result: any = {
		label: typeof Source.label === "string" ? Source.label : "Workspace",
	};

	try {
		if (Source.kind === "extension") {
			Result.extensionId = Source.extension;

			const Folder = Source.workspaceFolder;

			const Scope = Folder?.uri
				? ExtractURIComponents(Folder.uri)
				: Source.scope;

			if (Scope !== undefined) Result.scope = Scope;
		} else if (
			Source.kind === "workspace" ||
			Source.kind === "workspaceFile"
		) {
			Result.extensionId = "$core";

			const Folder =
				Source.config?.workspaceFolder ??
				(typeof Task?.getWorkspaceFolder === "function"
					? Task.getWorkspaceFolder()
					: undefined);

			const Scope = Folder?.uri
				? ExtractURIComponents(Folder.uri)
				: ExtractURIComponents(Source.config?.workspace?.configuration);

			Result.scope = Scope !== undefined ? Scope : 2;
		} else if (Source.kind === "user") {
			// `TaskDTO.to` defaults a missing scope to TaskScope.Workspace.
			Result.scope = 2;
		}
	} catch {
		/* swallow */
	}

	return Result;
};

/** Mirrors `ShellExecutionDTO.from` / `ProcessExecutionDTO.from` / `CustomExecutionDTO.from`. */
const TaskExecutionCommandOf = (Command: any): any => {
	const Name = Command?.name;

	const Args = Array.isArray(Command?.args)
		? Command.args.map((Each: any) =>
				typeof Each === "string" ? Each : String(Each?.value ?? ""),
			)
		: undefined;

	if (Command?.runtime === 2) {
		// RuntimeType.Process
		const Result: any = {
			args: Args ?? [],

			process:
				typeof Name === "string" ? Name : String(Name?.value ?? ""),
		};

		if (Command.options) {
			Result.options = {
				cwd: Command.options.cwd,

				env: Command.options.env,
			};
		}

		return Result;
	}

	if (Command?.runtime === 3) {
		// RuntimeType.CustomExecution
		return { customExecution: "customExecution" };
	}

	// RuntimeType.Shell (or a task without an explicit runtime).
	const Result: any =
		typeof Name === "string" && (Args === undefined || Args.length === 0)
			? { commandLine: Name }
			: {
					args: Args ?? [],

					command:
						typeof Name === "string"
							? Name
							: String(Name?.value ?? ""),
				};

	if (Command?.options) {
		const Options: any = {
			cwd: Command.options.cwd,

			env: Command.options.env,
		};

		if (Command.options.shell) {
			Options.executable = Command.options.shell.executable;

			Options.shellArgs = Command.options.shell.args;

			Options.shellQuoting = Command.options.shell.quoting;
		}

		Result.options = Options;
	}

	return Result;
};

/** Mirrors `TaskDTO.from` for a workbench `Task` so Cocoon's `TaskDTO.to` revives it. */
const TaskDTOOf = (Task: any): any => {
	const Properties = Task?.configurationProperties ?? {};

	const Command = Task?.command ?? {};

	const DTO: any = {
		_id: String(Task?._id ?? ""),

		definition: TaskDefinitionOf(Task),

		execution: TaskExecutionCommandOf(Command),

		hasDefinedMatchers: Task?.hasDefinedMatchers === true,

		isBackground: Properties.isBackground === true,

		name: String(Properties.name ?? Task?._label ?? ""),

		problemMatchers: Array.isArray(Properties.problemMatchers)
			? Properties.problemMatchers.filter(
					(Each: any) => typeof Each === "string",
				)
			: [],

		runOptions: Task?.runOptions ?? { reevaluateOnRerun: true },

		source: TaskSourceOf(Task),
	};

	if (Command.presentation && typeof Command.presentation === "object") {
		DTO.presentationOptions = { ...Command.presentation };
	}

	if (Properties.group !== undefined) {
		DTO.group = {
			_id:
				typeof Properties.group === "string"
					? Properties.group
					: (Properties.group?._id ?? ""),

			isDefault:
				typeof Properties.group === "object" &&
				Properties.group?.isDefault === true,
		};
	}

	if (Properties.detail) DTO.detail = Properties.detail;

	return DTO;
};

/** One reserved custom-execution start, keyed by the workbench Task object. */
interface TaskStart {
	id: string;

	execution: any;
}

/** Per-task-service dedupe state for `End`/`Terminated` forwarding. */
interface TaskLifecycleState {
	ended: globalThis.Set<string>;

	exitCodes: globalThis.Map<string, number | undefined>;

	taskStarts: globalThis.Map<object, TaskStart>;
}

/** Whether a workbench task runs an extension-provided `CustomExecution`. */
const IsCustomExecutionTask = (Task: any): boolean => {
	try {
		if (Task?.command?.runtime === 3) return true;

		return (
			TaskExecutionCommandOf(Task?.command ?? {})?.customExecution !==
			undefined
		);
	} catch {
		return false;
	}
};

/**
 * Reserves one custom-execution start for `Task` and tells the ext host
 * through `$onWillStartTask`; a second event for the same run reuses it.
 */
const ReserveCustomExecution = (
	Task: any,

	State: TaskLifecycleState,

	Execution: () => any,
): TaskStart => {
	if (SkyTaskAdapter.NativeExtensionHostOwns()) {
		return { execution: Execution(), id: MintUUID() };
	}

	const Existing = State.taskStarts.get(Task);

	if (Existing) return Existing;

	const Starting: TaskStart = { execution: Execution(), id: MintUUID() };

	State.taskStarts.set(Task, Starting);

	CocoonNotify("ExtHostTaskService$onWillStartTask", [
		Starting.execution.id,

		Starting.id,
	]);

	return Starting;
};

/**
 * Ends a reserved custom-execution start through `$OnDidEndTask` with the
 * reserved `startId`; a task without a reservation is left to the caller.
 */
const EndCustomExecution = (
	Task: any,

	State: TaskLifecycleState,
): boolean => {
	if (SkyTaskAdapter.NativeExtensionHostOwns()) return false;

	const Starting = State.taskStarts.get(Task);

	if (!Starting) return false;

	State.taskStarts.delete(Task);

	CocoonNotify("ExtHostTaskService$onDidEndTask", [
		Starting.execution,

		Starting.id,
	]);

	return true;
};

/**
 * Emits `sky://task/completed` through Tauri so every listener (including Sky's
 * `InstallDeadChannelListeners` relay to `cel:task:completed`) sees it once.
 * Falls back to the DOM relay when Tauri's event plugin is unavailable.
 */
const EmitTaskCompleted = (Payload: any): void => {
	const Fallback = (): void => {
		try {
			Relay("cel:task:completed", Payload);
		} catch {
			/* swallow */
		}
	};

	try {
		const Invoke = TauriInvoke();

		if (typeof Invoke !== "function") {
			Fallback();

			return;
		}

		Promise.resolve(
			Invoke("plugin:event|emit", {
				event: "sky://task/completed",

				payload: Payload,
			}),
		).catch(() => Fallback());
	} catch {
		Fallback();
	}
};

/**
 * Forwards one `ITaskEvent` to Cocoon's `ExtHostTask` reverse routes and emits
 * `sky://task/completed` on task end/termination.
 */
const ForwardTaskEvent = (
	Event: any,

	State: TaskLifecycleState,
): void => {
	if (SkyTaskAdapter.NativeExtensionHostOwns()) return;

	try {
		const Task = Event?.__task;

		if (!Task || typeof Task !== "object") return;

		const Kind = String(Event.kind ?? "");

		if (!Kind) return;

		const TaskID = String(Event.taskId ?? Task._id ?? "");

		const TerminalID =
			typeof Event.terminalId === "number" ? Event.terminalId : 0;

		// Keyed by task id only: `End` carries no `terminalId` while `Terminated`
		// does, and both must collapse into one end notification per run.
		const Key = TaskID;

		const Execution = (): any => ({
			id: TaskID,

			task: TaskDTOOf(Task),
		});

		switch (Kind) {
			case "start": {
				State.ended.delete(Key);

				State.exitCodes.delete(TaskID);

				if (IsCustomExecutionTask(Task)) {
					const Starting = ReserveCustomExecution(
						Task,

						State,

						Execution,
					);

					CocoonNotify("ExtHostTaskService$onDidStartTask", [
						Execution(),

						TerminalID,

						TaskDefinitionOf(Task),

						Starting.id,
					]);
				} else {
					// Three positional args only: Cocoon defaults `startId` to
					// the execution id; a JSON `null` in slot 3 would defeat
					// that default.
					CocoonNotify("ExtHostTaskService$onDidStartTask", [
						Execution(),

						TerminalID,

						TaskDefinitionOf(Task),
					]);
				}

				break;
			}

			case "customExecutionAccepted": {
				ReserveCustomExecution(Task, State, Execution);

				break;
			}

			case "customExecutionFinished": {
				EndCustomExecution(Task, State);

				break;
			}

			case "processStarted": {
				CocoonNotify("ExtHostTaskService$onDidStartTaskProcess", {
					id: TaskID,

					processId:
						typeof Event.processId === "number"
							? Event.processId
							: 0,
				});

				break;
			}

			case "processEnded": {
				State.exitCodes.set(
					TaskID,

					typeof Event.exitCode === "number"
						? Event.exitCode
						: undefined,
				);

				CocoonNotify("ExtHostTaskService$onDidEndTaskProcess", {
					exitCode:
						typeof Event.exitCode === "number"
							? Event.exitCode
							: undefined,

					id: TaskID,
				});

				break;
			}

			case "problemMatcherStarted": {
				CocoonNotify(
					"ExtHostTaskService$onDidStartTaskProblemMatchers",

					{
						execution: Execution(),
					},
				);

				break;
			}

			case "problemMatcherEnded":
			case "problemMatcherFoundErrors": {
				CocoonNotify("ExtHostTaskService$onDidEndTaskProblemMatchers", {
					execution: Execution(),

					hasErrors:
						Kind === "problemMatcherFoundErrors" ||
						Event.hasErrors === true,
				});

				break;
			}

			case "end":
			case "terminated": {
				if (State.ended.has(Key)) break;

				State.ended.add(Key);

				if (IsCustomExecutionTask(Task)) {
					EndCustomExecution(Task, State);
				} else {
					CocoonNotify("ExtHostTaskService$onDidEndTask", [
						Execution(),
					]);
				}

				EmitTaskCompleted({
					exitCode: State.exitCodes.get(TaskID),

					id: 0,

					name: String(
						Event.taskName ??
							Task?.configurationProperties?.name ??
							Task?._label ??
							"",
					),

					state: "ended",

					taskId: TaskID,
				});

				State.exitCodes.delete(TaskID);

				break;
			}

			default:
				break;
		}
	} catch {
		/* swallow - never let lifecycle forwarding break task execution */
	}
};

/** Subscribes the task lifecycle forwarder once per task service. */
const SubscribeTaskLifecycle = (TaskSvc: any): void => {
	if (SkyTaskAdapter.NativeExtensionHostOwns()) return;

	try {
		if (!TaskSvc || TaskSvc.__CEL_TASK_LIFECYCLE_SUBSCRIBED__) return;

		if (typeof TaskSvc.onDidStateChange !== "function") return;

		TaskSvc.__CEL_TASK_LIFECYCLE_SUBSCRIBED__ = true;

		const State: TaskLifecycleState = {
			ended: new globalThis.Set<string>(),

			exitCodes: new globalThis.Map<string, number | undefined>(),

			taskStarts: new globalThis.Map<object, TaskStart>(),
		};

		TaskSvc.__CEL_TASK_LIFECYCLE__ = State;

		TaskSvc.__CEL_TASK_LIFECYCLE_DISPOSABLE__ = TaskSvc.onDidStateChange(
			(Event: any) => ForwardTaskEvent(Event, State),
		);
	} catch {
		/* swallow */
	}
};

/**
 * Timeout for the typed Disabled problem-matcher ready gate: the stock
 * `problemMatchers` / `problemPatterns` extension-point handlers never run in
 * the Land workbench, so the stock `readyPromise` never settles and the gate
 * settles after this bounded budget instead.
 */
const ProblemMatcherReadyTimeoutMs = ResolveOperationClass(
	"ProblemMatcher.Ready",
).TimeoutMilliseconds;

/** Imports a runtime module URL without letting the Sky bundler resolve it at build time. */
const ImportRuntimeModule = async (URL: string): Promise<any> => {
	try {
		return await import(/* @vite-ignore */ URL);
	} catch {
		return undefined;
	}
};

/**
 * Resolves the tasks problem-matcher registry: the exposed service when
 * `CELExposeAccessor` is current, else the already-loaded workbench module via
 * a runtime import (a packaged accessor may predate the exposure).
 */
const ResolveProblemMatcherRegistry = async (
	Services: ServicesBag,
): Promise<any> => {
	try {
		const Exposed = ReadCelService<any>(
			CelServiceKey.ProblemMatcherRegistry,

			Services,
		);

		if (Exposed) return Exposed;
	} catch {
		/* swallow */
	}

	const Candidates: string[] = [];

	try {
		const Origin = (globalThis as any).location?.origin;

		if (typeof Origin === "string" && Origin.length > 0) {
			Candidates.push(
				`${Origin}/Static/Application/vs/workbench/contrib/tasks/common/problemMatcher.js`,
			);
		}
	} catch {
		/* swallow */
	}

	try {
		Candidates.push(
			new URL(
				"../Static/Application/vs/workbench/contrib/tasks/common/problemMatcher.js",

				import.meta.url,
			).href,
		);
	} catch {
		/* swallow */
	}

	for (const URL of Candidates) {
		const Module = await ImportRuntimeModule(URL);

		if (Module?.ProblemMatcherRegistry)
			return Module.ProblemMatcherRegistry;
	}

	return undefined;
};

/** Replaces one registry's ready gate with a bounded race; returns whether it was released. */
const ReleaseRegistryReady = (Registry: any, TaskSvc?: any): boolean => {
	const State: any = ((globalThis as any).__CEL_TASK_MATCHER_STATE__ ??= {});

	try {
		if (!Registry) return false;

		if (Registry.__CEL_PROBLEM_MATCHER_READY_RELEASED__) {
			State.released = true;

			return true;
		}

		const Ready = Registry.readyPromise;

		if (!Ready || typeof Ready.then !== "function") {
			State.released = false;

			State.reason = "no-ready-promise";

			return false;
		}

		Registry.__CEL_PROBLEM_MATCHER_READY_RELEASED__ = true;

		Registry.readyPromise = Promise.race([
			Promise.resolve(Ready).catch(() => undefined),

			new Promise((Resolve) =>
				ScheduleTimeout(
					SystemClock,

					() => Resolve(undefined),

					ProblemMatcherReadyTimeoutMs,
				),
			),
		]);

		// A workspace-task promise cached before the release is still awaiting
		// the old pending `readyPromise`; drop it so the next call recomputes.
		try {
			if (TaskSvc && TaskSvc._workspaceTasksPromise) {
				TaskSvc._workspaceTasksPromise = undefined;

				State.cacheCleared = true;
			}
		} catch {
			/* swallow */
		}

		State.released = true;

		return true;
	} catch {
		return false;
	}
};

/**
 * Releases `ProblemMatcherRegistry.readyPromise` for the typed Disabled
 * extension-contributed problem-matcher cell: the stock `problemMatchers` /
 * `problemPatterns` extension-point handlers never run in the Land workbench,
 * so the stock `readyPromise` never settles; this bounded race lets
 * `AbstractTaskService`'s `onReady()` awaits settle with the built-in matchers.
 * The exposed service is released synchronously; a runtime-import fallback
 * (for a packaged accessor that predates the exposure) releases when it loads.
 * When the stock extension-point handler pass runs in the renderer, delete this
 * release together with the timer (`ProblemMatcherReadyTimeoutMs`).
 */
const ReleaseProblemMatcherReady = (
	Services: ServicesBag,

	TaskSvc?: any,
): void => {
	const State: any = ((globalThis as any).__CEL_TASK_MATCHER_STATE__ ??= {});

	try {
		const Exposed = ReadCelService<any>(
			CelServiceKey.ProblemMatcherRegistry,

			Services,
		);

		if (Exposed) {
			State.source = "exposed";

			ReleaseRegistryReady(Exposed, TaskSvc);

			return;
		}

		State.source = "pending-import";

		void ResolveProblemMatcherRegistry(Services)
			.then((Registry) => {
				if (!Registry) {
					State.source = "missing";

					State.released = false;

					return;
				}

				State.source = "imported";

				ReleaseRegistryReady(Registry, TaskSvc);
			})
			.catch(() => {
				/* swallow */
			});
	} catch {
		/* swallow */
	}
};

/** Installs the task-service bootstrap and terminal launch adapter; returns whether the services were present. */
export const InstallTaskServiceBootstrap = (): boolean => {
	try {
		const Services: any = ReadCelService();

		const TaskSvc =
			ReadCelService<any>(CelServiceKey.TaskService, Services) ??
			ReadCelService<any>(CelServiceKey.Tasks, Services);

		if (!TaskSvc) return false;

		WrapTerminalCreate(
			ReadCelService<any>(CelServiceKey.Terminal, Services),
		);

		ReleaseProblemMatcherReady(Services, TaskSvc);

		if (!TaskSvc.__CEL_TASK_BOOTSTRAP__) {
			TaskSvc.__CEL_TASK_BOOTSTRAP__ = true;

			if (!SkyTaskAdapter.NativeExtensionHostOwns()) {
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
		}

		SubscribeTaskLifecycle(TaskSvc);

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

	const TryInstall = (): boolean => {
		if (Installed) return true;

		if (InstallTaskServiceBootstrap()) {
			Installed = true;

			return true;
		}

		return false;
	};

	if (TryInstall()) return;

	CreateKeyedRetryQueue<boolean>({
		MaxRetries: 20,

		RetryMs: ResolveOperationClass("Bridge.ServiceReadiness.Retry")
			.RetryMilliseconds,

		TryApply: () => TryInstall(),
	}).Set("task-service-bootstrap", true);
};
