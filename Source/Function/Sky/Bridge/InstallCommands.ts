/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallCommands.ts: routes `sky://command/{execute,register,unregister}` into the workbench's command services.
 *
 * ## Contract
 *
 * - `InstallCommands({ Register, GetServices, Invoke, ResolveUIRequest }) -> Promise<void>`: registers the three command channels.
 * - `execute`: runs `Services.Commands.executeCommand(<ID>, ...<Args>)` for both fire-and-forget and round-trip payloads and, when the payload carried a `RequestIdentifier`, answers it with the result (`null` on failure); a missing `Commands` service resolves `null` for round-trip requests and drops fire-and-forget ones. `args` may be an array (spread as positional arguments) or a single value (wrapped in one).
 * - `register`: accepts `{ commands: [...] }` or a single `{ id | commandID }` entry; registers each id once through `Services.CommandRegistry.registerCommand`, dropping the leading `ServicesAccessor` argument and forwarding the remaining arguments to Mountain's `commands:execute` IPC (`params: [id, ...args]`) so an extension-contributed command runs when the workbench invokes it.
 * - `unregister`: disposes and forgets the registered disposable for `<ID>`.
 * - MUST ignore a command id that is already registered.
 * - Command payloads are gated through the shared `ServiceReadiness` gate: `execute` runs immediately once `__CEL_SERVICES__.Commands` exists, `register`/`unregister` once `__CEL_SERVICES__.CommandRegistry` exists; otherwise they queue in arrival order and drain on `cel:services-ready` / `cel:workbench-ready` or the shared bounded poll.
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

import { IsNativeExtensionHostRPC } from "./NativeExtensionHostRPC.js";

import { CreateServiceGate } from "./ServiceReadiness.js";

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

	// `InstallSkyBridge` drains `sky:replay-events` (including retained
	// `_setContext` keys and extension commands) while the workbench may still
	// be publishing `__CEL_SERVICES__`; `Commands`/`CommandRegistry` come from
	// that bag. The shared gate queues payloads until the command service
	// exists, then applies them in arrival order (bounded 50 ms retry, also
	// woken by the ready events). Without this the replayed context keys were
	// dropped and the SCM view stayed on "Scanning folder for Git
	// repositories...".
	const CommandsGate = CreateServiceGate<ServicesProbe>({
		GetServices,

		Requires: ["Commands"],
	});

	// `register`/`unregister` only need the command registry; gating them on
	// `Commands` too would defer registration (and drop it when only the
	// registry is published, e.g. a minimal harness or a partial bag).
	const RegistryGate = CreateServiceGate<ServicesProbe>({
		GetServices,

		Requires: ["CommandRegistry"],
	});

	const GatedRegister = async (
		Gate: typeof CommandsGate,

		Channel: string,

		Handler: (RawPayload: any) => void,
	): Promise<void> => {
		await Register(Channel, (RawPayload: any) => {
			Gate.WhenReady(() => Handler(RawPayload));
		});
	};

	// Under `__LAND_EXTHOST_NATIVE_RPC__` Rest's IPCRenderer already bridges
	// `sky://command/execute` to the workbench's `vscode:runAction` listener.
	// Registering this handler as well would execute every such command
	// twice, so only the command-catalogue handlers below run in that mode.
	const NativeRPC = IsNativeExtensionHostRPC();

	if (!NativeRPC) {
		await GatedRegister(
			CommandsGate,

			SkyEvent.CommandExecute,
			async (RawPayload: any) => {
				const Services = GetServices();

				const RequestIdentifier = RawPayload?.RequestIdentifier;

				const Payload = RawPayload?.Payload ?? RawPayload;

				const ID = String(Payload?.id ?? Payload?.commandID ?? "");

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
					const Result = await Services.Commands.executeCommand(
						ID,
						...Args,
					);

					if (RequestIdentifier) {
						void ResolveUIRequest(
							RequestIdentifier,
							Result ?? null,
						);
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
			},
		);
	}

	const RegisterOneCommand = (Entry: any): void => {
		const Services = GetServices();

		if (!Services?.CommandRegistry) {
			ToMountain(
				"sky-bridge",

				"[SkyBridge] command register: CommandRegistry service unavailable",

				String(Entry?.id ?? Entry?.commandID ?? ""),
			);

			return;
		}

		const ID = String(Entry?.id ?? Entry?.commandID ?? "");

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

	await GatedRegister(RegistryGate, SkyEvent.CommandRegister, (Payload: any) => {
		if (Array.isArray(Payload?.commands)) {
			for (const Entry of Payload.commands) RegisterOneCommand(Entry);
		} else {
			RegisterOneCommand(Payload);
		}
	});

	await GatedRegister(RegistryGate, SkyEvent.CommandUnregister, (Payload: any) => {
		const ID = String(Payload?.id ?? Payload?.commandID ?? "");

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
