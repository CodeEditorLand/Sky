/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallCommands.ts: routes `sky://command/{execute,register,unregister}` into the workbench's command services.
 *
 * ## Contract
 *
 * - `InstallCommands({ Register, GetServices, Invoke, ResolveUIRequest }) -> Promise<void>`: registers the three command channels.
 * - `execute`: resolves the command through the generated `ContributionRegistry` dispatch row and the generated route/preset no-sink policy row (`CommandDispatch.ResolveCommandRoutePolicy`): an allowed command runs `Services.Commands.executeCommand(<ID>, ...<Args>)` and, when the payload carried a `RequestIdentifier`, answers it with the JSON-serialized result (`null` when the result is `undefined` or not JSON-serializable, or on failure). A typed refusal or typed discard (dispatch or owner `Disabled`, explicit `Discard`, no-sink route, missing `Commands` service, or an `ExtHost` command on a route without an extension host) records `RecordDiagnostic` with the typed policy and reason and answers a round-trip request with `null`; a fire-and-forget refusal is recorded, never a silent drop. Under `__LAND_EXTHOST_NATIVE_RPC__` the installer leaves fire-and-forget payloads to Rest's `IPCRenderer` listener and owns only the round-trip payloads, so every request executes exactly once. `args` may be an array (spread as positional arguments) or a single value (wrapped in one).
 * - `register`: accepts `{ commands: [...] }` or a single `{ id | commandID }` entry; registers each id once through `Services.CommandRegistry.registerCommand` only when the generated dispatch/route policy allows it, dropping the leading `ServicesAccessor` argument and forwarding the remaining arguments to Mountain's `commands:execute` IPC (`params: [id, ...args]`) so an extension-contributed command runs when the workbench invokes it. A refused registration records `RecordDiagnostic` with the typed policy and reason.
 * - `unregister`: disposes and forgets the registered disposable for `<ID>`.
 * - MUST ignore a command id that is already registered.
 * - Command payloads are gated through the shared `ServiceReadiness` gate: `execute` runs immediately once `__CEL_SERVICES__.Commands` exists, `register`/`unregister` once `__CEL_SERVICES__.CommandRegistry` exists; otherwise they queue in arrival order and drain on `cel:services-ready` / `cel:workbench-ready` or the shared bounded poll.
 *
 * ## Limits
 *
 * - A refused registration (dispatch/route refusal, missing `CommandRegistry` service) or empty id skips registration; failures are reported with `RecordDiagnostic` and do not throw.
 * - A fire-and-forget execute has no completion channel; failures and typed refusals are reported with `RecordDiagnostic` only. A round-trip command failure or refusal is reported with `RecordDiagnostic` and resolves `null`, because `ResolveUIRequest` carries only a result value.
 * - `RegisteredCommands` is per-install state; a second install starts empty.
 *
 * Because: batch registration avoids saturating Tauri's shared WKWebView IPC channel, where a per-command emit queued behind 1000+ register events.
 */
import {
	DecodeBoundaryJSON,
	FailBoundary,
} from "@codeeditorland/common/Target/Function/Boundary.js";

import { RecordEffect } from "@codeeditorland/common/Target/Function/EffectLedger.js";

import { CelServiceKey, ReadCelService } from "./Services.Registry.js";

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { SkyCommandsAdapter } from "../../../Generated/Bridge/SkyBridgeAdapters/Commands.js";

import ResolveCommandRoutePolicy from "./CommandDispatch.js";

import { CreateServiceGate } from "./ServiceReadiness.js";


import { ShouldYieldToStockRenderer } from "./StockEffect.js";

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

/** Read a non-empty round-trip request identifier from one raw command payload. */
const ReadRequestIdentifier = (RawPayload: any): string | undefined => {
	const Identifier = RawPayload?.RequestIdentifier;

	return typeof Identifier === "string" && Identifier.length > 0
		? Identifier
		: undefined;
};

/**
 * Convert one workbench command result into the JSON-serializable value
 * `ResolveUIRequest` can carry. `undefined`, functions and symbols become
 * `null`; circular or BigInt results are reported and become `null` instead
 * of failing Tauri's IPC serialization and leaving Mountain's pending request
 * unanswered until its timeout.
 */
const SerializeCommandResult = (ID: string, Value: unknown): unknown => {
	if (Value === undefined || Value === null) return null;

	try {
		const Serialized = JSON.stringify(Value);

		if (Serialized === undefined) return null;

		const Decoded = DecodeBoundaryJSON(Serialized);

		if (!Decoded.Accept) {
			return FailBoundary(
				Decoded.Diagnostic.Body.Path,

				Decoded.Diagnostic.Body.Message,

				Decoded.Diagnostic.Body.Code,
			);
		}

		return Decoded.Value;
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			"[SkyBridge] command result is not serializable",

			{
				Detail: [ID, Error]
					.map((Each) =>
						Each instanceof Error ? Each.message : String(Each),
					)
					.join(" | "),
				Source: "InstallCommands.ts:109",
				Tag: "sky-bridge",
			},
		);

		return null;
	}
};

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

		Requires: [CelServiceKey.Commands],
	});

	// `register`/`unregister` only need the command registry; gating them on
	// `Commands` too would defer registration (and drop it when only the
	// registry is published, e.g. a minimal harness or a partial bag).
	const RegistryGate = CreateServiceGate<ServicesProbe>({
		GetServices,

		Requires: [CelServiceKey.CommandRegistry],
	});

	const GatedRegister = async (
		Gate: typeof CommandsGate,

		Channel: string,

		Handler: (RawPayload: any) => void,

		Accept?: (RawPayload: any) => boolean,
	): Promise<void> => {
		await Register(Channel, (RawPayload: any) => {
			if (Accept && !Accept(RawPayload)) return;

			Gate.WhenReady(() => Handler(RawPayload));
		});
	};

	// Under native extension-host RPC Rest's IPCRenderer bridges fire-and-forget
	// `sky://command/execute` payloads to the workbench's `vscode:runAction`
	// listener, whose async return value is void. This handler owns every
	// round-trip payload (one carrying a `RequestIdentifier`): it runs the
	// command once and answers Mountain with the real serialized result. Rest
	// ignores round-trip payloads, so each request executes exactly once and
	// neither side races the reply. Stock renderer `MainThreadCommands` owns the
	// registry and raw `$executeCommand` when the generated
	// `SkyCommandsAdapter.NativeExtensionHostOwns()` policy consequence is true;
	// the `sky://command/register` / `sky://command/unregister` channels remain
	// available for non-native shells where the stock renderer receives no raw
	// ext-host frames.

	await GatedRegister(
		CommandsGate,

		SkyEvent.CommandExecute,

		async (RawPayload: any) => {
			const Services = GetServices();

			const RequestIdentifier = ReadRequestIdentifier(RawPayload);

			const Payload = RawPayload?.Payload ?? RawPayload;

			// Typed provenance: a stamped ext-host round trip is a duplicate of
			// the raw `$executeCommand` the stock renderer already ran over the
			// native MessagePort relay. Drop it without fabricating a result:
			// the stock renderer owns the real command result and settles the
			// request through the shared reply routing. Stamped Wind / Mountain /
			// Test / Native frames (and unstamped legacy frames, which are
			// Mountain-compatible through the descriptor policy) are executed
			// here exactly once.
			if (
				ShouldYieldToStockRenderer(
					RawPayload,

					SkyCommandsAdapter.EffectPolicy,

					SkyCommandsAdapter.NativeExtensionHostOwns(),
				)
			) {
				return;
			}

			const ID = String(Payload?.id ?? Payload?.commandID ?? "");

			if (!ID) {
				if (RequestIdentifier)
					void ResolveUIRequest(RequestIdentifier, null);

				return;
			}

			const CommandsService = ReadCelService<any>(
				CelServiceKey.Commands,
				Services,
			);

			const RoutePolicy = ResolveCommandRoutePolicy(
				ID,

				CommandsService !== undefined,
			);

			if (RoutePolicy.Body.Outcome !== "Allow") {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					RoutePolicy.Body.Outcome === "Discard"
						? "[SkyBridge] command execute discarded"
						: "[SkyBridge] command execute refused",

					{
						Detail: RoutePolicy.Body.Reason,
						Dispatch: RoutePolicy.Body.Dispatch,
						Owner: RoutePolicy.Body.Owner,
						Policy: RoutePolicy.Body.Policy,
						Route: RoutePolicy.Body.Route,
						Source: "InstallCommands.ts:230",
						Tag: "sky-bridge",
					},
				);

				if (RequestIdentifier)
					void ResolveUIRequest(RequestIdentifier, null);

				return;
			}

			try {
				const Result = await CommandsService.executeCommand(
					ID,
					...(Array.isArray(Payload?.args)
						? Payload.args
						: Payload?.args === undefined || Payload?.args === null
							? []
							: [Payload.args]),
				);

				// Runtime effect ledger: one CommandExecuted effect per command
				// this bridge actually executed, correlated by the round-trip
				// request identifier (else the command id).
				RecordEffect("CommandExecuted", {
					id: ID,

					requestId: RequestIdentifier ?? ID,
				});

				if (RequestIdentifier) {
					void ResolveUIRequest(
						RequestIdentifier,

						SerializeCommandResult(ID, Result),
					);
				}
			} catch (Error) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					"[SkyBridge] command execute failed",

					{
						Detail: [ID, Error]
							.map((Each) =>
								Each instanceof Error
									? Each.message
									: String(Each),
							)
							.join(" | "),
						Source: "InstallCommands.ts:273",
						Tag: "sky-bridge",
					},
				);

				if (RequestIdentifier) {
					void ResolveUIRequest(RequestIdentifier, null);
				}
			}
		},

		(RawPayload: any) =>
			!SkyCommandsAdapter.NativeExtensionHostOwns() ||
			ReadRequestIdentifier(RawPayload) !== undefined,
	);

	const RegisterOneCommand = (Entry: any): void => {
		if (SkyCommandsAdapter.NativeExtensionHostOwns()) return;

		const Services = GetServices();

		const ID = String(Entry?.id ?? Entry?.commandID ?? "");

		if (!ID) return;

		const RegistryService = ReadCelService<any>(
			CelServiceKey.CommandRegistry,
			Services,
		);

		const RoutePolicy = ResolveCommandRoutePolicy(
			ID,

			RegistryService !== undefined,
		);

		if (RoutePolicy.Body.Outcome !== "Allow") {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				"[SkyBridge] command register refused",

				{
					Detail: RoutePolicy.Body.Reason,
					Dispatch: RoutePolicy.Body.Dispatch,
					Owner: RoutePolicy.Body.Owner,
					Policy: RoutePolicy.Body.Policy,
					Route: RoutePolicy.Body.Route,
					Source: "InstallCommands.ts:300",
					Tag: "sky-bridge",
				},
			);

			return;
		}

		if (RegisteredCommands.has(ID)) return;

		try {
			const Disposable = RegistryService.registerCommand(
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
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				"[SkyBridge] command register failed",

				{
					Detail: [ID, Error]
						.map((Each) =>
							Each instanceof Error ? Each.message : String(Each),
						)
						.join(" | "),
					Source: "InstallCommands.ts:331",
					Tag: "sky-bridge",
				},
			);
		}
	};

	await GatedRegister(
		RegistryGate,

		SkyEvent.CommandRegister,

		(Payload: any) => {
			if (Array.isArray(Payload?.commands)) {
				for (const Entry of Payload.commands) RegisterOneCommand(Entry);
			} else {
				RegisterOneCommand(Payload);
			}
		},
	);

	await GatedRegister(
		RegistryGate,

		SkyEvent.CommandUnregister,

		(Payload: any) => {
			const ID = String(Payload?.id ?? Payload?.commandID ?? "");

			if (!ID) return;

			if (SkyCommandsAdapter.NativeExtensionHostOwns()) return;

			const Disposable = RegisteredCommands.get(ID);

			if (Disposable) {
				try {
					Disposable.dispose();
				} catch {
					/* swallow */
				}

				RegisteredCommands.delete(ID);
			}
		},
	);
};
