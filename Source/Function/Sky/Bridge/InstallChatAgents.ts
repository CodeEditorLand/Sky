/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallChatAgents.ts: registers Mountain's extension chat participants on the workbench chat agent service.
 *
 * @module Bridge/InstallChatAgents
 *
 * ## Contract
 *
 * - `InstallChatAgents({ GetServices, Invoke, Register, RegisterCleanup }) -> Promise<void>`: listens on Mountain's `sky://chat/*` channels emitted by the `MainThreadChat` effect from the ext host's `MainThreadChatAgents2` calls. `sky://chat/agent-registered` (`{ handle, extensionId, id, metadata, dynamicProps }`) registers an upstream `IChatAgent` implementation on the live workbench `IChatAgentService` (`Services.ChatAgentService` / `Services.ChatAgent`); `sky://chat/agent-updated` applies `updateAgent`; `sky://chat/agent-unregistered` disposes the registration. A static participant already present in the service gets `registerAgentImplementation(id, impl)`; when the workbench `IExtensionService` (`Services.Extension`) is still registering installed extensions the bridge waits for `whenInstalledExtensionsRegistered()` before deciding, so the renderer's `ChatExtensionPointHandler` can register the static data first. Otherwise it calls `registerDynamicAgent(data, impl)` with data derived from the registration payload (never a fabricated built-in agent).
 * - On install it also asks Mountain for `sky:chat:agents` so participants registered before the listeners attached (renderer reload) are replayed; `cel:services-ready` retries any registration whose workbench service was not yet available.
 * - `impl.invoke(request, progress, history, token)` forwards `cocoon:request` `ExtHostChatAgents2$invokeAgent` with `{ handle, request, context: { history } }` to Cocoon's ext-host `ExtHostChatAgents2.$invokeAgent`; the reply `{ errorDetails, timings, metadata, nextQuestion, details }` becomes the `IChatAgentResult` (a transport error becomes `{ errorDetails: { message, responseIsIncomplete: true } }`; a cancellation rejects with `CancelledError`, matching upstream). `token` cancellation sends the correlated `Cancel` envelope so Mountain cancels the Cocoon request and the ext-host token fires.
 * - `sky://chat/progress` (`{ requestId, chunks }`) feeds the pending `progress` callback: `[chunk, taskHandle]` tuples become `IChatTask` parts (`progressTask`/`progressTaskResult`/`warning`/`reference`), `$mid: 1` URI markers are revived with the workbench `URI` class, and the ext-host-only `beginToolInvocation`/`updateToolInvocation`/`externalEdits` chunks are skipped. `sky://chat/anchor-resolve` resolves inline-reference anchors on the active response model through `IChatService` when exposed.
 * - `impl.provideFollowups` / `provideChatTitle` / `provideChatSummary` forward `ExtHostChatAgents2$provideFollowups` / `$provideChatTitle` / `$provideChatSummary`; `setRequestTools` / `setYieldRequested` send the matching `cocoon:notify` notifications.
 * - `RegisterCleanup` (or `pagehide` outside the bridge) disposes every workbench registration and pending request once.
 * - `MUST` keep the service empty while no extension chat participant is registered: with no registration there is no agent and no fabricated response. `MUST` clean up on unregister so a disposed participant disappears from the workbench.
 *
 * ## Limits
 *
 * - Land ships no chat model backend, agent host or Copilot provider extension: the bridge makes an installed extension's own `vscode.chat.createChatParticipant` handler reachable; it never fabricates a model response or credentials. Upstream `ExtHostChatAgents2.$invokeAgent` resolves `request.model` before calling the participant handler and requires a default language model (vendor `copilot`, default for the chat location); with no model provider registered the ext host answers `Language model unavailable`. A test participant that streams static markdown without a model must therefore also register a minimal default language model provider (or run alongside a provider extension); the bridge passes that error through unchanged.
 * - Static participant metadata (name, description, slash commands, `isDefault`) comes from the renderer's own `chatParticipants` extension point registration. If the renderer has no static registration for the id, the bridge registers a dynamic agent from the payload, which cannot recover contribution-only fields such as `isDefault`.
 * - Chat participant completion providers, participant detection, session customization providers, feedback/action events, question-carousel answers and `$releaseSession` are not bridged in this pass; the workbench `MainThreadChatAgents2` is not connected in Land, so those ext-host callbacks stay unmapped.
 * - A progress chunk that arrives after the renderer cleared its pending request is dropped. The inline-reference anchor is resolved only when `IChatService` is exposed and the session/response model still exists.
 */

import {
	CancelledError,
	RequestWithCorrelation,
	type CancellationTokenLike,
} from "./Correlation.js";

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { OnServicesReady } from "./ServiceReadiness.js";

/** One registered extension chat agent mirrored from Mountain. */
interface ChatAgentRegistration {

	handle: string;

	extensionId: string;

	id: string;

	metadata: Record<string, any>;

	dynamicProps?: Record<string, any>;

	disposed: boolean;

	registration?: { dispose?: () => void };
}

/** One in-flight agent invocation awaiting progress/anchor events. */
interface PendingChatRequest {

	progress: (parts: any[]) => void;

	sessionResource: any;
}

const SNAPSHOT_METHOD = "sky:chat:agents";

/** Unwraps a possible `{ value }` reverse-request envelope. */
const UnwrapReply = (Raw: any): any => {

	if (
		Raw &&
		typeof Raw === "object" &&
		!Array.isArray(Raw) &&
		"value" in Raw &&
		Object.keys(Raw).length === 1
	) {
		return (Raw as any).value;
	}

	return Raw;
};

/** Reads the extension identifier text from a string or `{ value }` object. */
const ExtensionIDOf = (Raw: any): string => {

	if (typeof Raw === "string") return Raw;

	if (Raw && typeof Raw === "object") {
		if (typeof Raw.value === "string") return Raw.value;

		if (typeof Raw.id === "string") return Raw.id;
	}

	return "";
};

/** Revives `$mid: 1` URI markers with the workbench `URI` class. */
const ReviveValue = (Raw: any, URI: any): any => {

	if (!Raw || typeof Raw !== "object") return Raw;

	if (Array.isArray(Raw)) {
		return Raw.map((Item) => ReviveValue(Item, URI));
	}

	if (Raw.$mid === 1) {
		try {
			if (typeof URI?.revive === "function") return URI.revive(Raw);

			if (typeof URI?.from === "function") return URI.from(Raw);
		} catch {
			return Raw;
		}

		return Raw;
	}

	const Out: Record<string, any> = {};

	for (const Key of Object.keys(Raw)) {
		Out[Key] = ReviveValue(Raw[Key], URI);
	}

	return Out;
};

/** Workbench-shaped `IChatTask` for one `[progressTask, handle]` stream chunk. */
class ChatTask {

	public readonly kind = "progressTask";

	public readonly progress: any[] = [];

	private readonly Listeners = new Set<(part: any) => void>();

	private readonly Deferred: Promise<string | void>;

	private Resolve!: (value: string | void) => void;

	private Settled = false;

	public readonly content: any;

	constructor(Content: any) {
		this.content = Content;

		this.Deferred = new Promise<string | void>((Resolve) => {
			this.Resolve = Resolve;
		});
	}

	public get onDidAddProgress(): (Listener: (part: any) => void) => {
		dispose(): void;
	} {
		return (Listener) => {
			this.Listeners.add(Listener);

			return {
				dispose: () => {
					this.Listeners.delete(Listener);
				},
			};
		};
	}

	public task(): Promise<string | void> {
		return this.Deferred;
	}

	public isSettled(): boolean {
		return this.Settled;
	}

	public complete(Value: string | void): void {
		if (this.Settled) return;

		this.Settled = true;

		this.Resolve(Value);
	}

	public add(Progress: any): void {
		this.progress.push(Progress);

		for (const Listener of this.Listeners) Listener(Progress);
	}

	public toJSON(): any {
		return {
			content: this.content,

			kind: "progressTaskSerialized",

			progress: this.progress,
		};
	}
}

export default async (Dependencies: {
	GetServices: () => Record<string, unknown> | null;

	Invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

	Register?: (Channel: string, Handler: (Payload: any) => void) => unknown;

	RegisterCleanup?: (Cleanup: () => void) => void;
}): Promise<void> => {

	const { GetServices, Invoke, Register, RegisterCleanup } = Dependencies;

	/** The live workbench `IChatAgentService`, when the chat contribution loaded. */
	const AgentServiceOf = (): any =>
		(GetServices() as any)?.ChatAgentService ??
		(GetServices() as any)?.ChatAgent ??
		(GetServices() as any)?.ChatAgents;

	/** The live workbench `IChatService`, when exposed. */
	const ChatServiceOf = (): any =>
		(GetServices() as any)?.ChatService ?? (GetServices() as any)?.Chat;

	/** The workbench `URI` class used to revive marshalled URI markers. */
	const URITypeOf = (): any => (GetServices() as any)?.URI;

	const Agents = new Map<string, ChatAgentRegistration>();

	const PendingRequests = new Map<string, PendingChatRequest>();

	const Tasks = new Map<string, ChatTask>();

	let Disposed = false;

	let SnapshotLoaded = false;

	/** Fire-and-forget Cocoon notification; failures are ignored. */
	const Notify = (Method: string, Payload: Record<string, unknown>): void => {
		try {
			void Invoke("MountainIPCInvoke", {
				method: Channel.CocoonNotify,
				params: [Method, Payload],
			}).catch(() => {});
		} catch {
			/* reverse bridge may be unavailable during teardown */
		}
	};

	/** Sends one cancellable `cocoon:request` and unwraps the reply envelope. */
	const SendRequest = async <T>(
		Method: string,

		Payload: Record<string, unknown>,

		Token?: CancellationTokenLike,
	): Promise<T> => {
		const Reply = await RequestWithCorrelation<T>(
			Invoke,

			Channel.CocoonRequest,

			[Method, Payload],

			Token ? { Token } : {},
		);

		return UnwrapReply(Reply);
	};

	/** Maps renderer history entries onto the ext-host DTO shape. */
	const HistoryDTOOf = (History: any): any[] =>
		(Array.isArray(History) ? History : []).map((Entry: any) => ({
			request: Entry?.request,

			response: Entry?.response ?? [],

			result: Entry?.result ?? {},
		}));

	/** Keeps only the `IChatAgentResult` fields from the ext-host reply. */
	const ResultOf = (Reply: any): any => {
		if (typeof Reply === "string" && Reply.length > 0) {
			return {
				errorDetails: { message: Reply, responseIsIncomplete: true },
			};
		}

		if (!Reply || typeof Reply !== "object" || Array.isArray(Reply)) {
			return {};
		}

		const Result: Record<string, any> = {};

		for (const Key of [
			"details",

			"errorDetails",

			"metadata",

			"nextQuestion",

			"timings",
		]) {
			if (Key in Reply) Result[Key] = (Reply as any)[Key];
		}

		return Result;
	};

	/** Builds the upstream `IChatAgentData` for dynamic registration. */
	const AgentDataOf = (Record: ChatAgentRegistration): any => {
		const Metadata = ReviveValue(Record.metadata ?? {}, URITypeOf()) ?? {};

		const Dynamic = Record.dynamicProps ?? {};

		const ExtensionID = Record.extensionId;

		const Dot = ExtensionID.indexOf(".");

		const Publisher = Dot > 0 ? ExtensionID.slice(0, Dot) : ExtensionID;

		return {
			capabilities: undefined,

			description: Dynamic["description"] ?? Metadata.description,

			disambiguation: [],

			extensionDisplayName: ExtensionID,

			extensionId: {
				_lower: ExtensionID.toLowerCase(),

				value: ExtensionID,
			},

			extensionPublisherId: Publisher,

			extensionVersion: undefined,

			fullName: Dynamic["fullName"] ?? Metadata.fullName,

			id: Record.id,

			isDefault: Metadata.isDefault === true,

			isDynamic: true,

			locations: ["panel"],

			metadata: Metadata,

			modes: ["ask", "edit", "agent"],

			name: Dynamic["name"] ?? Metadata.name ?? Record.id,

			publisherDisplayName: Dynamic["publisherName"],

			slashCommands: [],
		};
	};

	/** Builds the `IChatAgentImplementation` forwarded to the ext host. */
	const ImplementationOf = (Record: ChatAgentRegistration): any => ({
		invoke: async (
			Request: any,

			Progress: (parts: any[]) => void,

			History: any[],

			Token: CancellationTokenLike,
		): Promise<any> => {
			if (Token?.isCancellationRequested) {
				throw new CancelledError("", "cancelled");
			}

			const RequestID = String(Request?.requestId ?? "");

			const Pending: PendingChatRequest = {
				progress: Progress,

				sessionResource: Request?.sessionResource,
			};

			PendingRequests.set(RequestID, Pending);

			try {
				const Reply = await SendRequest<any>(
					"ExtHostChatAgents2$invokeAgent",

					{
						context: { history: HistoryDTOOf(History) },

						handle: Record.handle,

						request: Request,
					},

					Token,
				);

				return ResultOf(Reply);
			} catch (Failure: any) {
				if (
					Failure instanceof CancelledError ||
					Failure?.name === "CancelledError" ||
					Token?.isCancellationRequested
				) {
					throw Failure;
				}

				return {
					errorDetails: {
						message:
							Failure instanceof Error
								? Failure.message
								: String(Failure),

						responseIsIncomplete: true,
					},
				};
			} finally {
				if (PendingRequests.get(RequestID) === Pending) {
					PendingRequests.delete(RequestID);
				}
			}
		},

		provideChatSummary: async (
			History: any[],

			Token: CancellationTokenLike,
		): Promise<string | undefined> => {
			try {
				const Reply = await SendRequest<any>(
					"ExtHostChatAgents2$provideChatSummary",

					{ handle: Record.handle, history: HistoryDTOOf(History) },

					Token,
				);

				return typeof Reply === "string" ? Reply : undefined;
			} catch {
				return undefined;
			}
		},

		provideChatTitle: async (
			History: any[],

			Token: CancellationTokenLike,
		): Promise<string | undefined> => {
			try {
				const Reply = await SendRequest<any>(
					"ExtHostChatAgents2$provideChatTitle",

					{ handle: Record.handle, history: HistoryDTOOf(History) },

					Token,
				);

				return typeof Reply === "string" ? Reply : undefined;
			} catch {
				return undefined;
			}
		},

		provideFollowups: async (
			Request: any,

			Result: any,

			History: any[],

			Token: CancellationTokenLike,
		): Promise<any[]> => {
			if (!Record.metadata?.["hasFollowups"]) return [];

			try {
				const Reply = await SendRequest<any>(
					"ExtHostChatAgents2$provideFollowups",

					{
						context: { history: HistoryDTOOf(History) },

						handle: Record.handle,

						request: Request,

						result: Result ?? {},
					},

					Token,
				);

				return Array.isArray(Reply) ? Reply : [];
			} catch {
				return [];
			}
		},

		setRequestTools: (
			RequestID: string,

			Tools: Record<string, boolean>,
		): void => {
			Notify("ExtHostChatAgents2$setRequestTools", {
				requestId: RequestID,

				tools: Tools ?? {},
			});
		},

		setYieldRequested: (RequestID: string, Value: boolean): void => {
			Notify("ExtHostChatAgents2$setYieldRequested", {
				requestId: RequestID,

				value: Value === true,
			});
		},
	});

	/** Disposes one workbench registration once. */
	const DisposeRegistration = (Record: ChatAgentRegistration): void => {
		const Current = Record.registration;

		Record.registration = undefined;

		try {
			Current?.dispose?.();
		} catch {
			/* the chat agent service may already be torn down */
		}
	};

	/** Resolves once the workbench extension service registered installed extensions. */
	const ExtensionReadyOf = (): Promise<unknown> | undefined => {
		try {
			const ExtensionService = (GetServices() as any)?.Extension;

			if (
				typeof ExtensionService?.whenInstalledExtensionsRegistered ===
				"function"
			) {
				const Pending =
					ExtensionService.whenInstalledExtensionsRegistered();

				if (Pending && typeof Pending.then === "function") {
					return Promise.resolve(Pending);
				}
			}
		} catch {
			/* fall through to the immediate dynamic registration */
		}

		return undefined;
	};

	/** Registers the record on the live `IChatAgentService`; false when unavailable. */
	const RegisterAgent = (
		Record: ChatAgentRegistration,

		Ready = false,
	): boolean => {
		if (Record.disposed || Disposed) return false;

		const Service = AgentServiceOf();

		if (!Service) return false;

		const Implementation = ImplementationOf(Record);

		const HasImplementation =
			typeof Service.registerAgentImplementation === "function";

		const HasDynamic = typeof Service.registerDynamicAgent === "function";

		if (!HasImplementation && !HasDynamic) return false;

		DisposeRegistration(Record);

		let Existing: any;

		try {
			Existing =
				typeof Service.getAgent === "function"
					? Service.getAgent(Record.id, true)

					: undefined;
		} catch {
			Existing = undefined;
		}

		if (Existing && HasImplementation) {
			try {
				Record.registration = Service.registerAgentImplementation(
					Record.id,

					Implementation,
				);

				return true;
			} catch {
				/* fall back to a dynamic registration below */
			}
		}

		// Upstream `MainThreadChatAgents2.$registerAgent` waits for installed
		// extensions before resolving the static participant data. Mirror that
		// so the renderer's `ChatExtensionPointHandler` can register the static
		// agent (and its `isDefault`/commands) before falling back to a dynamic
		// registration derived from the payload.
		if (!Ready && !Record.dynamicProps) {
			const Pending = ExtensionReadyOf();

			if (Pending) {
				void Pending.then(() => {
					if (
						Record.disposed ||
						Disposed ||
						Agents.get(Record.handle) !== Record ||
						Record.registration
					) {
						return;
					}

					RegisterAgent(Record, true);
				});

				return false;
			}
		}

		if (HasDynamic) {
			try {
				Record.registration = Service.registerDynamicAgent(
					AgentDataOf(Record),

					Implementation,
				);

				return true;
			} catch {
				Record.registration = undefined;
			}
		}

		if (HasImplementation && typeof Service.registerAgent === "function") {
			try {
				const DataRegistration = Service.registerAgent(
					Record.id,

					AgentDataOf(Record),
				);

				try {
					const ImplRegistration =
						Service.registerAgentImplementation(
							Record.id,

							Implementation,
						);

					Record.registration = {
						dispose: () => {
							try {
								ImplRegistration?.dispose?.();
							} finally {
								DataRegistration?.dispose?.();
							}
						},
					};

					return true;
				} catch {
					DataRegistration?.dispose?.();
				}
			} catch {
				/* agent id may already be registered by the renderer */
			}
		}

		return false;
	};

	/** Applies one `sky://chat/agent-registered` (or snapshot) payload. */
	const ApplyRegistered = (Payload: any): void => {
		const Handle = String(Payload?.handle ?? "");

		const ID = String(Payload?.id ?? "");

		if (!Handle || !ID) return;

		const Previous = Agents.get(Handle);

		if (Previous) {
			Previous.disposed = true;

			DisposeRegistration(Previous);
		}

		const Record: ChatAgentRegistration = {
			disposed: false,

			dynamicProps:
				Payload?.dynamicProps &&
				typeof Payload.dynamicProps === "object"
					? Payload.dynamicProps
					: undefined,

			extensionId: ExtensionIDOf(Payload?.extensionId),

			handle: Handle,

			id: ID,

			metadata:
				Payload?.metadata && typeof Payload.metadata === "object"
					? Payload.metadata
					: {},
		};

		Agents.set(Handle, Record);

		RegisterAgent(Record);
	};

	/** Applies one `sky://chat/agent-updated` payload. */
	const ApplyUpdated = (Payload: any): void => {
		const Handle = String(Payload?.handle ?? "");

		const Record = Agents.get(Handle);

		if (!Record) return;

		const Metadata =
			Payload?.metadata && typeof Payload.metadata === "object"
				? Payload.metadata
				: {};

		Record.metadata = Metadata;

		if (!Record.registration) {
			RegisterAgent(Record);

			return;
		}

		const Service = AgentServiceOf();

		if (typeof Service?.updateAgent === "function") {
			try {
				Service.updateAgent(
					Record.id,

					ReviveValue(Metadata, URITypeOf()),
				);
			} catch {
				/* the agent may not be activated in the renderer yet */
			}
		}
	};

	/** Applies one `sky://chat/agent-unregistered` payload. */
	const ApplyUnregistered = (Payload: any): void => {
		const Handle = String(Payload?.handle ?? "");

		const Record = Agents.get(Handle);

		if (!Record) return;

		Record.disposed = true;

		DisposeRegistration(Record);

		Agents.delete(Handle);
	};

	/** Routes one `sky://chat/progress` batch into the pending progress callback. */
	const ApplyProgress = (Payload: any): void => {
		const RequestID = String(Payload?.requestId ?? "");

		const Pending = PendingRequests.get(RequestID);

		if (!Pending) return;

		const Chunks: any[] = Array.isArray(Payload?.chunks)

			? Payload.chunks
			: [];

		const URI = URITypeOf();

		const Parts: any[] = [];

		for (const Item of Chunks) {
			const IsTuple = Array.isArray(Item);

			const Chunk = IsTuple ? Item[0] : Item;

			const TaskHandle = IsTuple ? Item[1] : undefined;

			if (!Chunk || typeof Chunk !== "object") continue;

			const Kind = Chunk.kind;

			// Upstream MainThreadChatAgents2 feeds these into
			// ILanguageModelToolsService / the editing session rather than the
			// response progress callback; the bridge has no such handle here.
			if (
				Kind === "externalEdits" ||
				Kind === "beginToolInvocation" ||
				Kind === "updateToolInvocation"
			) {
				continue;
			}

			if (TaskHandle !== undefined) {
				const TaskID = `${RequestID}_${TaskHandle}`;

				if (Kind === "progressTask") {
					const Task = new ChatTask(ReviveValue(Chunk.content, URI));

					Tasks.set(TaskID, Task);

					Parts.push(Task);
				} else if (Kind === "progressTaskResult") {
					const Task = Tasks.get(TaskID);

					if (Task) {
						const Content = ReviveValue(Chunk.content, URI);

						Task.complete(
							Content && typeof Content === "object"
								? Content.value
								: undefined,
						);

						Tasks.delete(TaskID);
					}
				} else if (Kind === "warning" || Kind === "reference") {
					Tasks.get(TaskID)?.add(ReviveValue(Chunk, URI));
				}

				continue;
			}

			Parts.push(ReviveValue(Chunk, URI));
		}

		if (Parts.length > 0) {
			try {
				Pending.progress(Parts);
			} catch {
				/* the renderer response model may be disposed */
			}
		}
	};

	/** Resolves one `sky://chat/anchor-resolve` on the active response model. */
	const ApplyAnchorResolve = (Payload: any): void => {
		const RequestID = String(Payload?.requestId ?? "");

		const Pending = PendingRequests.get(RequestID);

		if (!Pending) return;

		const ChatService = ChatServiceOf();

		if (
			!ChatService ||
			typeof ChatService.getSession !== "function" ||
			!Pending.sessionResource
		) {
			return;
		}

		try {
			const Session = ChatService.getSession(Pending.sessionResource);

			const Response = Session?.getRequests?.()?.find(
				(Entry: any) => Entry?.id === RequestID,
			)?.response;

			const Anchor = ReviveValue(Payload?.anchor, URITypeOf());

			if (
				Response &&
				typeof Response.resolveInlineReference === "function" &&
				Anchor
			) {
				Response.resolveInlineReference(Payload?.handle, Anchor);
			}
		} catch {
			/* the session may already be disposed */
		}
	};

	/** Drops finished task records for one completed request. */
	const ApplyProgressComplete = (Payload: any): void => {
		const RequestID = String(Payload?.requestId ?? "");

		if (!RequestID) return;

		for (const Key of [...Tasks.keys()]) {
			if (Key.startsWith(`${RequestID}_`)) Tasks.delete(Key);
		}
	};

	/** Replays Mountain's stored agent registrations for a late-attached bridge. */
	const LoadSnapshot = async (): Promise<void> => {
		if (Disposed || SnapshotLoaded) return;

		SnapshotLoaded = true;

		try {
			const Reply = UnwrapReply(
				await Invoke("MountainIPCInvoke", {
					method: SNAPSHOT_METHOD,
					params: [],
				}),
			);

			const Rows = Array.isArray((Reply as any)?.agents)

				? (Reply as any).agents
				: [];

			for (const Row of Rows) {
				if (!Row || typeof Row !== "object") continue;

				const Handle = String(Row.handle ?? Row.key ?? "");

				if (!Handle || Agents.has(Handle)) continue;

				ApplyRegistered({
					dynamicProps: Row.dynamicProps,

					extensionId: Row.extensionId,

					handle: Handle,

					id: Row.id,

					metadata: Row.metadata,
				});
			}
		} catch {
			SnapshotLoaded = false;
		}
	};

	if (typeof Register === "function") {
		await Register(SkyEvent.ChatAgentRegistered, ApplyRegistered);

		await Register(SkyEvent.ChatAgentUpdated, ApplyUpdated);

		await Register(SkyEvent.ChatAgentUnregistered, ApplyUnregistered);

		await Register(SkyEvent.ChatProgress, ApplyProgress);

		await Register(SkyEvent.ChatAnchorResolve, ApplyAnchorResolve);

		await Register(SkyEvent.ChatProgressComplete, ApplyProgressComplete);
	}

	void LoadSnapshot();

	// A registration that arrived before the workbench chat service was exposed
	// is retried when the services-ready event fires.
	OnServicesReady(
		() => {
			for (const Record of Agents.values()) {
				if (!Record.registration) RegisterAgent(Record);
			}

			if (!SnapshotLoaded) void LoadSnapshot();
		},

		{ Once: false },
	);

	const Cleanup = (): void => {
		if (Disposed) return;

		Disposed = true;

		for (const Record of Agents.values()) {
			Record.disposed = true;

			DisposeRegistration(Record);
		}

		Agents.clear();

		PendingRequests.clear();

		Tasks.clear();
	};

	if (typeof RegisterCleanup === "function") {
		RegisterCleanup(Cleanup);
	} else if (typeof window !== "undefined") {
		window.addEventListener("pagehide", Cleanup, { once: true });
	}
};
