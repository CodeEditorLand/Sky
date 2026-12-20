/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallCommands.ts: routes `sky://command/{execute,register,unregister}` into the workbench's command services.
 *
 * ## Contract
 *
 * - `InstallCommands({ Register, GetServices, Invoke, ResolveUIRequest }) -> Promise<void>`: registers the three command channels.
 * - `execute`: runs `Services.Commands.executeCommand(<Id>, ...<Args>)` and, when the payload carried a `RequestIdentifier`, answers it with the result (`null` on failure); a missing `Commands` service drops the request.
 * - `register`: accepts `{ commands: [...] }` or a single `{ id | commandId }` entry; registers each id once through `Services.CommandRegistry.registerCommand`, dropping the leading `ServicesAccessor` argument and answering each call through `Invoke("ResolveUIRequest", { RequestID: "command:<Id>", Result: { args, cid } })`.
 * - `unregister`: disposes and forgets the registered disposable for `<Id>`.
 * - MUST ignore a command id that is already registered.
 *
 * ## Limits
 *
 * - A missing `CommandRegistry` or empty id skips registration; failures are reported with `ToMountain` and do not throw.
 * - `RegisteredCommands` is per-install state; a second install starts empty.
 *
 * Because: batch registration avoids saturating Tauri's shared WKWebView IPC channel, where a per-command emit queued behind 1000+ register events.
 */
import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { ToMountain } from "./Diagnostic.js";

/** The invoke shape this installer uses. */
type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

/** Answer one pending UI request by identifier. */
type ResolveUIRequest = (RequestId: string, Result: unknown) => unknown;

/** The subset of `ICommandService` this installer calls. */
interface CommandsService {

	/** Run command `<Id>` with `<Args>`. */
	executeCommand(Id: string, ...Args: unknown[]): Promise<unknown>;
}

/** The subset of `CommandsRegistry` this installer calls. */
interface CommandRegistry {

	/** Register a handler under `<Id>`; the returned disposable unregisters it. */
	registerCommand(
		Id: string,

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

		if (!Services?.Commands) return;

		const RequestIdentifier = RawPayload?.RequestIdentifier;

		const Payload = RawPayload?.Payload ?? RawPayload;

		const Id = String(Payload?.id ?? Payload?.commandId ?? "");

		const Arguments = Array.isArray(Payload?.args) ? Payload.args : [];

		try {
			const Result = await Services.Commands.executeCommand(
				Id,
				...Arguments,
			);

			if (RequestIdentifier) {
				void ResolveUIRequest(RequestIdentifier, Result ?? null);
			}
		} catch (Error) {
			ToMountain(
				"sky-bridge",

				"[SkyBridge] command execute failed",

				Id,

				Error,
			);

			if (RequestIdentifier) {
				void ResolveUIRequest(RequestIdentifier, null);
			}
		}
	});

	const RegisterOneCommand = (Entry: any): void => {
		const Services = GetServices();

		if (!Services?.CommandRegistry) return;

		const Id = String(Entry?.id ?? Entry?.commandId ?? "");

		if (!Id) return;

		if (RegisteredCommands.has(Id)) return;

		try {
			const Disposable = Services.CommandRegistry.registerCommand(
				Id,

				(...AllArguments: unknown[]) => {
					const CallerArguments = AllArguments.slice(1);

					return Invoke("ResolveUIRequest", {
						RequestID: `command:${Id}`,
						Result: { args: CallerArguments, cid: Id },
					}).catch(() => undefined);
				},
			);

			RegisteredCommands.set(Id, Disposable);
		} catch (Error) {
			ToMountain(
				"sky-bridge",

				"[SkyBridge] command register failed",

				Id,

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
		const Id = String(Payload?.id ?? Payload?.commandId ?? "");

		if (!Id) return;

		const Disposable = RegisteredCommands.get(Id);

		if (Disposable) {
			try {
				Disposable.dispose();
			} catch {
				/* swallow */
			}

			RegisteredCommands.delete(Id);
		}
	});
};
