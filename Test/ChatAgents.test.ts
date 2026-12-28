/**
 * # Sky/Test/ChatAgents.test.ts: extension chat participants reach the workbench chat agent service.
 *
 * @module Test/ChatAgents
 *
 * ## Contract
 *
 * - With no `sky://chat/agent-registered` event the installer leaves
 *   `IChatAgentService` untouched (no fabricated agent or response).
 * - A registration for an id the service already knows statically uses
 *   `registerAgentImplementation(id, impl)`; otherwise the installer calls
 *   `registerDynamicAgent(data, impl)` with data derived from the payload.
 * - `impl.invoke` sends `cocoon:request` `ExtHostChatAgents2$invokeAgent` with
 *   `{ handle, request, context: { history } }`, maps the ext-host reply onto
 *   `IChatAgentResult` (dropping telemetry-only fields), and turns a transport
 *   failure into an honest `errorDetails`.
 * - `sky://chat/progress` chunks become `IChatProgress` parts: `$mid: 1` URIs
 *   are revived, `[progressTask, handle]` tuples become an `IChatTask` whose
 *   result settles the task, and ext-host-only tool chunks are skipped.
 * - `sky://chat/anchor-resolve` resolves inline-reference anchors on the
 *   active response model when `IChatService` is exposed.
 * - Follow-ups, titles, summaries, tool selection and yield updates forward to
 *   the matching `ExtHostChatAgents2` routes; `sky://chat/agent-updated`
 *   updates the service; `sky://chat/agent-unregistered` and cleanup dispose
 *   the workbench registration.
 * - Cancelling the renderer token rejects the invocation with
 *   `CancelledError` and sends the correlated `Cancel` envelope.
 * - `MUST` fail if the bridge fabricates an agent, swallows a provider error
 *   into success, or leaks a registration after unregister/cleanup.
 *
 * ## Limits
 *
 * - The workbench `IChatAgentService`, `IChatService`, URI class, Tauri
 *   listener and Cocoon ext host are recording fakes; the real workbench chat
 *   view is not executed here.
 */

import { describe, expect, it, vi } from "vitest";

import InstallChatAgents from "../Source/Function/Sky/Bridge/InstallChatAgents.js";

/** Installs the bridge over recording chat services and invoker. */
const Install = async (
	Options: {
		Services?: boolean;

		StaticAgent?: boolean;

		ChatService?: boolean;

		GetAgent?: (ID: string) => any;

		Reply?: (Command: string, Args?: any) => Promise<unknown> | unknown;
	} = {},
) => {

	const Handlers = new Map<string, (Payload: any) => void>();

	const Invoke = vi.fn(async (Command: string, Args?: any) => {
		if (Options.Reply) return Options.Reply(Command, Args);

		if (Args?.method === "sky:chat:agents") return { agents: [] };

		return {};
	});

	const Implementations = new Map<string, any>();

	const Registrations: Array<{ dispose: ReturnType<typeof vi.fn> }> = [];

	const Dynamic: Array<{ Data: any; Impl: any }> = [];

	const Updated: Array<{ ID: string; Metadata: any }> = [];

	const Service: any = {
		getAgent: vi.fn((ID: string) =>
			Options.GetAgent
				? Options.GetAgent(ID)
				: Options.StaticAgent && ID === "test.participant"
					? {
							extensionId: { value: "test.ext" },
							id: ID,
							isDefault: true,
							locations: ["panel"],
							metadata: {},
							modes: ["ask"],
							name: "Test Participant",
							slashCommands: [],
						}
					: undefined,
		),

		registerAgentImplementation: vi.fn((ID: string, Impl: any) => {
			Implementations.set(ID, Impl);

			const Registration = {
				dispose: vi.fn(() => {
					if (Implementations.get(ID) === Impl) {
						Implementations.delete(ID);
					}
				}),
			};

			Registrations.push(Registration);

			return Registration;
		}),

		registerDynamicAgent: vi.fn((Data: any, Impl: any) => {
			Dynamic.push({ Data, Impl });

			Implementations.set(Data.id, Impl);

			const Registration = {
				dispose: vi.fn(() => {
					if (Implementations.get(Data.id) === Impl) {
						Implementations.delete(Data.id);
					}
				}),
			};

			Registrations.push(Registration);

			return Registration;
		}),

		updateAgent: vi.fn((ID: string, Metadata: any) => {
			Updated.push({ ID, Metadata });
		}),
	};

	const ResolveInlineReference = vi.fn();

	const ChatService: any = {
		getSession: vi.fn(() => ({
			getRequests: () => [
				{
					id: "request-1",
					response: {
						resolveInlineReference: ResolveInlineReference,
					},
				},
			],
		})),
	};

	const Services: Record<string, unknown> = {};

	if (Options.Services !== false) {
		Services.ChatAgentService = Service;

		Services.URI = { revive: (Raw: any) => ({ revived: Raw }) };
	}

	if (Options.ChatService !== false) {
		Services.ChatService = ChatService;
	}

	const Cleanups: Array<() => void> = [];

	await InstallChatAgents({
		GetServices: () => Services,

		Invoke: Invoke as any,

		Register: async (Channel: string, Handler: (Payload: any) => void) => {
			Handlers.set(Channel, Handler);
		},

		RegisterCleanup: (Cleanup: () => void) => {
			Cleanups.push(Cleanup);
		},
	});

	return {
		ChatService,

		Cleanups,

		Dynamic,

		Emit: (Channel: string, Payload: any) =>
			Handlers.get(Channel)?.(Payload),

		Handlers,

		Implementations,

		Invoke,

		Registrations,

		ResolveInlineReference,

		Service,

		Services,

		Updated,
	};
};

/** A cancellation token whose listener can be fired by the test. */
const CreateToken = () => {

	const Listeners: Array<() => void> = [];

	const Token = {
		isCancellationRequested: false,

		onCancellationRequested: vi.fn((Listener: () => void) => {
			Listeners.push(Listener);

			return {
				dispose: () => {
					const At = Listeners.indexOf(Listener);

					if (At !== -1) Listeners.splice(At, 1);
				},
			};
		}),
	};

	return {
		Cancel: () => {
			Token.isCancellationRequested = true;

			for (const Listener of [...Listeners]) Listener();
		},

		Token,
	};
};

const Request = {

	agentId: "test.participant",

	command: undefined,

	message: "hello",

	requestId: "request-1",

	sessionResource: { $mid: 1, path: "/chat/1", scheme: "chat" },

	variables: { variables: [] },
};

const History = [
	{

		request: Request,

		response: [{ content: { value: "earlier" }, kind: "markdownContent" }],

		result: {},
	},
];

const ReplyWith = (Reply: any) =>
	vi.fn(async (Command: string, Args?: any) => {
		if (Args?.method === "sky:chat:agents") return { agents: [] };

		if (Args?.method === "cocoon:request") return Reply;

		return {};
	});

describe("chat agents bridge", () => {
	it("does not fabricate an agent when no extension participant registered", async () => {
		const { Cleanups, Dynamic, Implementations, Service } = await Install();

		expect(Service.registerAgentImplementation).not.toHaveBeenCalled();

		expect(Service.registerDynamicAgent).not.toHaveBeenCalled();

		expect(Dynamic).toEqual([]);

		expect(Implementations.size).toBe(0);

		for (const Cleanup of Cleanups) Cleanup();

		expect(Service.registerAgentImplementation).not.toHaveBeenCalled();
	});

	it("registers the implementation of a statically contributed participant and cleans up", async () => {
		const {
			Dynamic,
			Emit,
			Implementations,
			Registrations,
			Service,
			Updated,
		} = await Install({ StaticAgent: true });

		Emit("sky://chat/agent-registered", {
			dynamicProps: undefined,
			extensionId: { _lower: "test.ext", value: "test.ext" },
			handle: 3,
			id: "test.participant",
			metadata: { hasFollowups: true },
		});

		expect(Service.registerAgentImplementation).toHaveBeenCalledTimes(1);

		expect(Service.registerAgentImplementation.mock.calls[0][0]).toBe(
			"test.participant",
		);

		expect(Dynamic).toEqual([]);

		expect(Implementations.has("test.participant")).toBe(true);

		Emit("sky://chat/agent-updated", {
			handle: 3,
			id: "test.participant",
			metadata: { hasFollowups: false, sampleRequest: "hello" },
		});

		expect(Updated).toEqual([
			{
				ID: "test.participant",
				Metadata: { hasFollowups: false, sampleRequest: "hello" },
			},
		]);

		Emit("sky://chat/agent-unregistered", { handle: 3 });

		expect(Registrations[0].dispose).toHaveBeenCalledTimes(1);

		expect(Implementations.size).toBe(0);
	});

	it("registers a dynamic agent from the registration payload", async () => {
		const { Dynamic, Emit, Service } = await Install();

		Emit("sky://chat/agent-registered", {
			dynamicProps: {
				description: "A test agent",
				fullName: "Test Dynamic",
				name: "Dynamic Agent",
				publisherName: "Test Publisher",
			},
			extensionId: "test.ext",
			handle: 7,
			id: "test.dynamic",
			metadata: { hasFollowups: true },
		});

		expect(Service.registerAgentImplementation).not.toHaveBeenCalled();

		expect(Service.registerDynamicAgent).toHaveBeenCalledTimes(1);

		expect(Dynamic.length).toBe(1);

		const Data = Dynamic[0].Data;

		expect(Data.id).toBe("test.dynamic");

		expect(Data.name).toBe("Dynamic Agent");

		expect(Data.fullName).toBe("Test Dynamic");

		expect(Data.description).toBe("A test agent");

		expect(Data.publisherDisplayName).toBe("Test Publisher");

		expect(Data.extensionId).toEqual({
			_lower: "test.ext",
			value: "test.ext",
		});

		expect(Data.extensionPublisherId).toBe("test");

		expect(Data.isDynamic).toBe(true);

		expect(Data.metadata).toEqual({ hasFollowups: true });

		expect(Data.locations).toEqual(["panel"]);

		expect(Data.modes).toEqual(["ask", "edit", "agent"]);

		expect(Data.slashCommands).toEqual([]);

		expect(Data.disambiguation).toEqual([]);
	});

	it("forwards invoke to Cocoon and maps the ext-host result", async () => {
		const Reply = {
			details: "details",

			errorCallstack: "stack",

			errorDetails: { message: "boom" },

			errorName: "Error",

			metadata: { key: 1 },

			nextQuestion: { prompt: "next" },

			timings: { totalElapsed: 5 },
		};

		const { Emit, Implementations, Invoke } = await Install({
			Reply: () => Reply,
			StaticAgent: true,
		});

		Emit("sky://chat/agent-registered", {
			extensionId: "test.ext",
			handle: 3,
			id: "test.participant",
			metadata: { hasFollowups: true },
		});

		const Impl = Implementations.get("test.participant");

		const Progress = vi.fn();

		const Result = await Impl.invoke(
			Request,

			Progress,

			History,

			CreateToken().Token,
		);

		expect(Result).toEqual({
			details: "details",

			errorDetails: { message: "boom" },

			metadata: { key: 1 },

			nextQuestion: { prompt: "next" },

			timings: { totalElapsed: 5 },
		});

		const Call = Invoke.mock.calls.find(
			([, Args]: any[]) => Args?.method === "cocoon:request",
		);

		expect(Call?.[0]).toBe("MountainIPCInvoke");

		expect(Call?.[1].params[0]).toBe("ExtHostChatAgents2$invokeAgent");

		expect(Call?.[1].params[1]).toEqual({
			context: {
				history: [
					{
						request: Request,
						response: History[0].response,
						result: {},
					},
				],
			},

			handle: "3",

			request: Request,
		});

		expect(typeof Call?.[1].correlationID).toBe("string");

		expect(Progress).not.toHaveBeenCalled();
	});

	it("returns an honest error result when Cocoon is unreachable", async () => {
		const { Emit, Implementations } = await Install({
			Reply: (Command: string, Args?: any) => {
				if (Args?.method === "sky:chat:agents") return { agents: [] };

				throw new Error("cocoon disconnected");
			},

			StaticAgent: true,
		});

		Emit("sky://chat/agent-registered", {
			extensionId: "test.ext",
			handle: 3,
			id: "test.participant",
			metadata: {},
		});

		const Result = await Implementations.get("test.participant").invoke(
			Request,

			vi.fn(),

			[],

			CreateToken().Token,
		);

		expect(Result).toEqual({
			errorDetails: {
				message: "cocoon disconnected",
				responseIsIncomplete: true,
			},
		});
	});

	it("streams progress chunks, revives URIs and settles a progress task", async () => {
		let ResolveInvoke: ((Value: any) => void) | undefined;

		const { Emit, Implementations } = await Install({
			Reply: (Command: string, Args?: any) => {
				if (Args?.method === "sky:chat:agents") return { agents: [] };

				if (Args?.method === "cocoon:request") {
					return new Promise((Resolve) => {
						ResolveInvoke = Resolve;
					});
				}

				return {};
			},

			StaticAgent: true,
		});

		Emit("sky://chat/agent-registered", {
			extensionId: "test.ext",
			handle: 3,
			id: "test.participant",
			metadata: {},
		});

		const Impl = Implementations.get("test.participant");

		const Progress = vi.fn();

		const Pending = Impl.invoke(
			Request,

			Progress,

			History,

			CreateToken().Token,
		);

		await Promise.resolve();

		await Promise.resolve();

		Emit("sky://chat/progress", {
			chunks: [
				{ content: { value: "hello" }, kind: "markdownContent" },

				{
					inlineReference: { $mid: 1, path: "/a.ts", scheme: "file" },
					kind: "inlineReference",
				},

				[{ content: { value: "Working" }, kind: "progressTask" }, 0],

				[{ content: { value: "careful" }, kind: "warning" }, 0],

				[{ content: { value: "done" }, kind: "progressTaskResult" }, 0],

				{ kind: "beginToolInvocation", toolCallId: "tool-1" },

				{ kind: "updateToolInvocation", toolCallId: "tool-1" },
			],

			requestId: "request-1",
		});

		expect(Progress).toHaveBeenCalledTimes(1);

		const Parts = Progress.mock.calls[0][0];

		expect(Parts.length).toBe(3);

		expect(Parts[0]).toEqual({
			content: { value: "hello" },
			kind: "markdownContent",
		});

		expect(Parts[1].inlineReference.revived).toEqual({
			$mid: 1,
			path: "/a.ts",
			scheme: "file",
		});

		expect(Parts[2].kind).toBe("progressTask");

		expect(Parts[2].content).toEqual({ value: "Working" });

		expect(Parts[2].isSettled()).toBe(true);

		expect(await Parts[2].task()).toBe("done");

		expect(Parts[2].progress).toEqual([
			{ content: { value: "careful" }, kind: "warning" },
		]);

		expect(Parts[2].toJSON()).toEqual({
			content: { value: "Working" },

			kind: "progressTaskSerialized",

			progress: [{ content: { value: "careful" }, kind: "warning" }],
		});

		ResolveInvoke?.({});

		expect(await Pending).toEqual({});

		Emit("sky://chat/progress", {
			chunks: [{ content: { value: "late" }, kind: "markdownContent" }],
			requestId: "request-1",
		});

		expect(Progress).toHaveBeenCalledTimes(1);
	});

	it("resolves inline-reference anchors on the active response model", async () => {
		let ResolveInvoke: ((Value: any) => void) | undefined;

		const { Emit, Implementations, ResolveInlineReference } = await Install(
			{
				Reply: (Command: string, Args?: any) => {
					if (Args?.method === "sky:chat:agents")

						return { agents: [] };

					if (Args?.method === "cocoon:request") {
						return new Promise((Resolve) => {
							ResolveInvoke = Resolve;
						});
					}

					return {};
				},

				StaticAgent: true,
			},
		);

		Emit("sky://chat/agent-registered", {
			extensionId: "test.ext",
			handle: 3,
			id: "test.participant",
			metadata: {},
		});

		const Pending = Implementations.get("test.participant").invoke(
			Request,

			vi.fn(),

			History,

			CreateToken().Token,
		);

		await Promise.resolve();

		await Promise.resolve();

		Emit("sky://chat/anchor-resolve", {
			anchor: { $mid: 1, path: "/b.ts", scheme: "file" },
			handle: "anchor-1",
			requestId: "request-1",
		});

		expect(ResolveInlineReference).toHaveBeenCalledTimes(1);

		expect(ResolveInlineReference.mock.calls[0][0]).toBe("anchor-1");

		expect(ResolveInlineReference.mock.calls[0][1].revived).toEqual({
			$mid: 1,
			path: "/b.ts",
			scheme: "file",
		});

		ResolveInvoke?.({});

		await Pending;
	});

	it("forwards follow-ups, titles, summaries, tool selection and yield updates", async () => {
		const { Emit, Implementations, Invoke } = await Install({
			Reply: (Command: string, Args?: any) => {
				if (Args?.method === "sky:chat:agents") return { agents: [] };

				if (Args?.method === "cocoon:request") {
					if (
						Args.params[0] === "ExtHostChatAgents2$provideFollowups"
					)

						return [{ prompt: "next", title: "Next" }];

					if (
						Args.params[0] === "ExtHostChatAgents2$provideChatTitle"
					)

						return "A title";

					if (
						Args.params[0] ===
						"ExtHostChatAgents2$provideChatSummary"
					)

						return "A summary";
				}

				return {};
			},

			StaticAgent: true,
		});

		Emit("sky://chat/agent-registered", {
			extensionId: "test.ext",
			handle: 3,
			id: "test.participant",
			metadata: { hasFollowups: true },
		});

		const Impl = Implementations.get("test.participant");

		const Token = CreateToken().Token;

		expect(
			await Impl.provideFollowups(
				Request,

				{ metadata: {} },

				History,

				Token,
			),
		).toEqual([{ prompt: "next", title: "Next" }]);

		expect(await Impl.provideChatTitle(History, Token)).toBe("A title");

		expect(await Impl.provideChatSummary(History, Token)).toBe("A summary");

		const Requests = Invoke.mock.calls.filter(
			([, Args]: any[]) => Args?.method === "cocoon:request",
		);

		expect(Requests.map(([, Args]: any[]) => Args.params[0])).toEqual([
			"ExtHostChatAgents2$provideFollowups",

			"ExtHostChatAgents2$provideChatTitle",

			"ExtHostChatAgents2$provideChatSummary",
		]);

		expect(Requests[0][1].params[1]).toEqual({
			context: {
				history: [
					{
						request: Request,
						response: History[0].response,
						result: {},
					},
				],
			},

			handle: "3",

			request: Request,

			result: { metadata: {} },
		});

		expect(Requests[1][1].params[1]).toEqual({
			handle: "3",

			history: [
				{ request: Request, response: History[0].response, result: {} },
			],
		});

		Impl.setRequestTools("request-1", { tool: true });

		Impl.setYieldRequested("request-1", true);

		const Notifications = Invoke.mock.calls.filter(
			([, Args]: any[]) => Args?.method === "cocoon:notify",
		);

		expect(Notifications.map(([, Args]: any[]) => Args.params)).toEqual([
			[
				"ExtHostChatAgents2$setRequestTools",

				{ requestId: "request-1", tools: { tool: true } },
			],

			[
				"ExtHostChatAgents2$setYieldRequested",

				{ requestId: "request-1", value: true },
			],
		]);
	});

	it("cancels the in-flight invocation with a correlated Cancel envelope", async () => {
		const { Emit, Implementations, Invoke } = await Install({
			Reply: (Command: string, Args?: any) => {
				if (Args?.method === "sky:chat:agents") return { agents: [] };

				if (Args?.method === "cocoon:request")

					return new Promise(() => {});

				return {};
			},

			StaticAgent: true,
		});

		Emit("sky://chat/agent-registered", {
			extensionId: "test.ext",
			handle: 3,
			id: "test.participant",
			metadata: {},
		});

		const { Cancel, Token } = CreateToken();

		const Progress = vi.fn();

		const Pending = Implementations.get("test.participant").invoke(
			Request,

			Progress,

			History,

			Token,
		);

		await Promise.resolve();

		await Promise.resolve();

		const RequestCall = Invoke.mock.calls.find(
			([, Args]: any[]) => Args?.method === "cocoon:request",
		);

		expect(RequestCall).toBeDefined();

		Cancel();

		await expect(Pending).rejects.toThrow(/cancelled/);

		const CancelCall = Invoke.mock.calls.find(
			([Command]: any[]) => Command === "MountainIPCReceiveMessage",
		);

		expect(CancelCall).toBeDefined();

		expect(CancelCall?.[1].message.channel).toBe("sky");

		expect(CancelCall?.[1].message.data.Kind).toBe("Cancel");

		expect(CancelCall?.[1].message.data.CorrelationID).toBe(
			RequestCall?.[1].correlationID,
		);

		Emit("sky://chat/progress", {
			chunks: [{ content: { value: "late" }, kind: "markdownContent" }],
			requestId: "request-1",
		});

		expect(Progress).not.toHaveBeenCalled();
	});

	it("disposes every registration on cleanup", async () => {
		const { Cleanups, Dynamic, Emit, Implementations } = await Install();

		Emit("sky://chat/agent-registered", {
			dynamicProps: { name: "One" },
			extensionId: "test.one",
			handle: 1,
			id: "test.one",
			metadata: {},
		});

		Emit("sky://chat/agent-registered", {
			dynamicProps: { name: "Two" },
			extensionId: "test.two",
			handle: 2,
			id: "test.two",
			metadata: {},
		});

		expect(Dynamic.length).toBe(2);

		expect(Implementations.size).toBe(2);

		for (const Cleanup of Cleanups) Cleanup();

		expect(Implementations.size).toBe(0);

		for (const Registration of Dynamic) {
			expect(Registration.Impl).toBeDefined();
		}
	});

	it("waits for installed extensions before choosing static or dynamic registration", async () => {
		let ReadyResolve: ((Value: boolean) => void) | undefined;

		let StaticReady = false;

		const { Dynamic, Emit, Implementations, Services } = await Install({
			GetAgent: (ID) =>
				StaticReady && ID === "test.participant"
					? { id: ID, isDefault: true, metadata: {} }

					: undefined,
		});

		let ReadyPromise: Promise<boolean> | undefined;

		Services.Extension = {
			whenInstalledExtensionsRegistered: () =>
				(ReadyPromise ??= new Promise<boolean>((Resolve) => {
					ReadyResolve = Resolve;
				})),
		};

		Emit("sky://chat/agent-registered", {
			extensionId: "test.ext",
			handle: 3,
			id: "test.participant",
			metadata: {},
		});

		expect(Dynamic.length).toBe(0);

		expect(Implementations.size).toBe(0);

		Emit("sky://chat/agent-registered", {
			extensionId: "test.ext",
			handle: 4,
			id: "test.unknown",
			metadata: {},
		});

		StaticReady = true;

		ReadyResolve?.(true);

		await Promise.resolve();

		await Promise.resolve();

		await Promise.resolve();

		expect(Implementations.has("test.participant")).toBe(true);

		expect(Dynamic.some((Entry) => Entry.Data.id === "test.unknown")).toBe(
			true,
		);

		expect(
			Dynamic.some((Entry) => Entry.Data.id === "test.participant"),
		).toBe(false);
	});
});
