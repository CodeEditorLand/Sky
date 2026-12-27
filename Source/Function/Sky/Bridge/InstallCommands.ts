/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallCommands.ts: routes `sky://command/{execute,register,unregister}` into the workbench's command services.
 *
 * ## Contract
 *
 * - `InstallCommands({ Register, GetServices, Invoke, ResolveUIRequest }) -> Promise<void>`: registers the three command channels.
 * - `execute`: runs `Services.Commands.executeCommand(<ID>, ...<Args>)` for both fire-and-forget and round-trip payloads and, when the payload carried a `RequestIdentifier`, answers it with the result (`null` on failure); a missing `Commands` service resolves `null` for round-trip requests and drops fire-and-forget ones. `args` may be an array (spread as positional arguments) or a single value (wrapped in one).
 * - `register`: accepts `{ commands: [...] }` or a single `{ id | commandId }` entry; registers each id once through `Services.CommandRegistry.registerCommand`, dropping the leading `ServicesAccessor` argument and forwarding the remaining arguments to Mountain's `commands:execute` IPC (`params: [id, ...args]`) so an extension-contributed command runs when the workbench invokes it.
 * - `unregister`: disposes and forgets the registered disposable for `<ID>`.
 * - MUST ignore a command id that is already registered.
 *
 * ## Limits
 *
 * - A missing `CommandRegistry` or empty id skips registration; failures are reported with `ToMountain` and do not throw.
 * - A fire-and-forget execute has no completion channel; failures are reported with `ToMountain` only.
 * - `RegisteredCommands` is per-install state; a second install starts empty.
 *
 * Because: batch registration avoids saturating Tauri's shared WKWebView IPC channel, where a per-command emit queued behind 1000+ register events.
 */
import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import ToMountain from "./Diagnostic.js";

/** The invoke shape this installer uses. */
type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

/** Answer one pending UI request by identifier. */
type ResolveUIRequest = (RequestID: string, Result: unknown) => unknown;

/** The subset of `ICommandService` this installer calls. */
interface CommandsService {
	/** Run command `<ID>` with `<Args>`. */
	executeCommand(ID: string, ...Args: unknown[]): Promise<unknown>;
}

/** The subset of `CommandsRegistry` this installer calls. */
interface CommandRegistry {
	/** Register a handler under `<ID>`; the returned disposable unregisters it. */
	registerCommand(
		ID: string,

		Handler: (...Args: unknown[]) => unknown,
	): { dispose(): void };
}

/** Service handles this installer reads from `__CEL_SERVICES__`. */
interface ServicesProbe {
	/** Command service. */
	Commands?: CommandsService;

	/** Command registry. */
	CommandRegistry?: CommandRegistry;
}

/** Register the command execute, register and unregister listeners. */
export default async (Dependencies: {
	Register: (
		Channel: string,

		Handler: (Payload: any) => void,
	) => Promise<void>;

	GetServices: () => ServicesProbe | null;

	Invoke: Invoke;

	ResolveUIRequest: ResolveUIRequest;
}): Promise<void> => {
	const { Register, GetServices, Invoke, ResolveUIRequest } = Dependencies;

	/** Disposables for the commands registered through this installer. */
	const RegisteredCommands = new Map<string, { dispose(): void }>();

	await Register(SkyEvent.CommandExecute, async (RawPayload: any) => {
		const Services = GetServices();

		const RequestIdentifier = RawPayload?.RequestIdentifier;

		const Payload = RawPayload?.Payload ?? RawPayload;

		const ID = String(Payload?.id ?? Payload?.commandId ?? "");

		if (!ID) {
			if (RequestIdentifier)
				void ResolveUIRequest(RequestIdentifier, null);

			return;
		}

		if (!Services?.Commands) {
			ToMountain(
				"sky-bridge",

				"[SkyBridge] command execute: Commands service unavailable",

				ID,
			);

			if (RequestIdentifier)
				void ResolveUIRequest(RequestIdentifier, null);

			return;
		}

		const Args = Array.isArray(Payload?.args)
			? Payload.args
			: Payload?.args === undefined || Payload?.args === null
				? []
				: [Payload.args];

		try {
			const Result = await Services.Commands.executeCommand(ID, ...Args);

			if (RequestIdentifier) {
				void ResolveUIRequest(RequestIdentifier, Result ?? null);
			}
		} catch (Error) {
			ToMountain(
				"sky-bridge",

				"[SkyBridge] command execute failed",

				ID,

				Error,
			);

			if (RequestIdentifier) {
				void ResolveUIRequest(RequestIdentifier, null);
			}
		}
	});

	const RegisterOneCommand = (Entry: any): void => {
		const Services = GetServices();

		if (!Services?.CommandRegistry) {
			ToMountain(
				"sky-bridge",

				"[SkyBridge] command register: CommandRegistry service unavailable",

				String(Entry?.id ?? Entry?.commandId ?? ""),
			);

			return;
		}

		const ID = String(Entry?.id ?? Entry?.commandId ?? "");

		if (!ID) return;

		if (RegisteredCommands.has(ID)) return;

		try {
			const Disposable = Services.CommandRegistry.registerCommand(
				ID,

				(...AllArguments: unknown[]) => {
					return Invoke("MountainIPCInvoke", {
						method: "commands:execute",
						params: [ID, ...AllArguments.slice(1)],
					}).catch(() => undefined);
				},
			);

			RegisteredCommands.set(ID, Disposable);
		} catch (Error) {
			ToMountain(
				"sky-bridge",

				"[SkyBridge] command register failed",

				ID,

				Error,
			);
		}
	};

	await Register(SkyEvent.CommandRegister, (Payload: any) => {
		if (Array.isArray(Payload?.commands)) {
			for (const Entry of Payload.commands) RegisterOneCommand(Entry);
		} else {
			RegisterOneCommand(Payload);
		}
	});

	await Register(SkyEvent.CommandUnregister, (Payload: any) => {
		const ID = String(Payload?.id ?? Payload?.commandId ?? "");

		if (!ID) return;

		const Disposable = RegisteredCommands.get(ID);

		if (Disposable) {
			try {
				Disposable.dispose();
			} catch {
				/* swallow */
			}

			RegisteredCommands.delete(ID);
		}
	});
};
