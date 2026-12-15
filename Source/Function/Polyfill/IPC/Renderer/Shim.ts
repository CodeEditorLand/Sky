/**
 * @module IPCRendererShim
 *
 * @description
 * Comprehensive polyfill for Electron's ipcRenderer API.
 * Maps Electron IPC channels to Tauri commands for full compatibility.
 *
 * @feature_set
 * - send(channel, ...args) - Send message to main process
 * - sendSync(channel, ...args) - Synchronous send (polyfilled as async with warning)
 * - invoke(channel, ...args) - Invoke main and get response
 * - on(channel, listener) - Register listener
 * - once(channel, listener) - One-time listener
 * - removeListener(channel, listener) - Remove listener
 * - removeAllListeners(channel) - Remove all listeners for channel
 * - sendTo(channel, args, callback) - Client-side request-reply pattern
 * - onReply(channel, handler) - Register reply handler
 *
 * @ipc_channel_mapping
 * - logger:* → Mountain logging service
 * - policy:* → Mountain policy service
 * - sign:* → Mountain signing service
 * - userDataProfiles:* → Mountain user data service
 * - localFileSystem:* → Mountain file system service
 * - crashReporter:* → Mountain crash reporting
 * - encryption:* → Mountain encryption service
 * - machineId:* → Mountain machine ID service
 *
 * @phase 2 of Approach A3 implementation
 */

// ============================================================================
// Imports
// ============================================================================

import type {
	IpcRenderer,
	IPCRendererEvent,
} from "@codeeditorland/rest/Target/Microsoft/VSCode/out/vs/base/parts/sandbox/electron-browser/electronTypes.js";

// ============================================================================
// Types
// ============================================================================

/**
 * Channel mapping from Electron to Tauri commands
 */
interface IPCChannelMapping {

	electronPattern: RegExp;

	tauriCommand: string;

	transform?: (args: unknown[]) => Record<string, unknown>;
}

/**
 * Reply handler for client-side request-reply pattern
 */
type ReplyHandler = (response: unknown) => void;

/**
 * SendTo request with callback
 */
interface SendToRequest {

	channel: string;

	args: unknown[];

	callback: ReplyHandler;

	timestamp: number;
}

// ============================================================================
// Tauri Integration
// ============================================================================

/**
 * Invoke Tauri command with proper error handling
 */
async function invokeTauri<T>(
	command: string,

	args: Record<string, unknown> = {},
): Promise<T> {

	try {
		// Tauri 2.x: core.invoke, Tauri 1.x: invoke
		const Invoke =
			(window as any).__TAURI__?.core?.invoke ??
			(window as any).__TAURI__?.invoke ??
			(window as any).TAURI?.invoke;

		if (typeof Invoke === "function") {
			// Colon-prefixed methods (e.g. `file:write`,
			// `shared_process:invoke`) are not registered as direct Tauri
			// commands - Rust function names can't contain colons. They
			// dispatch through Mountain's single `MountainIPCInvoke`
			// command, which unwraps `params` back into the positional
			// `Vec<Value>` the internal handlers consume. Route
			// transparently so this shim behaves like the rest of
			// Wind/Sky/Output.
			if (command.includes(":")) {
				return await Invoke("MountainIPCInvoke", {
					method: command,
					params: args,
				});
			}

			return await Invoke(command, args);
		}

		throw new Error(`Tauri invoke not available for command: ${command}`);
	} catch (error: unknown) {
		throw error;
	}
}

/**
 * Send Tauri command (no response)
 */
function sendTauri(command: string, args: Record<string, unknown> = {}): void {

	try {
		// Tauri 2.x: core.invoke, Tauri 1.x: invoke
		const Invoke =
			(window as any).__TAURI__?.core?.invoke ??
			(window as any).__TAURI__?.invoke ??
			(window as any).TAURI?.invoke;

		if (typeof Invoke === "function") {
			// Same colon-prefix routing rule as `invokeTauri` above -
			// keep the fire-and-forget form symmetric with the awaited
			// form so both paths reach Mountain consistently.
			const Call = command.includes(":")

				? Invoke("MountainIPCInvoke", {
						method: command,
						params: args,
					})

				: Invoke(command, args);

			Call.catch((Error: unknown) => {
				(globalThis as any).__LAND_POLYFILL_TELEMETRY__?.On(
					"ipc.fire-and-forget",

					Error,

					{ Command: command },
				);
			});
		}
	} catch (Error) {
		(globalThis as any).__LAND_POLYFILL_TELEMETRY__?.On(
			"ipc.fire-and-forget",

			Error,

			{ Command: command, Phase: "invoke-resolve" },
		);
	}
}

// ============================================================================
// IPC Channel Mappings
// ============================================================================

/**
 * Map Electron IPC channels to Tauri commands
 */
const IPC_CHANNEL_MAPPINGS: IPCChannelMapping[] = [
	// Logger service
	{

		electronPattern: /^logger:(log|warn|error|info|debug|trace|critical)$/,

		tauriCommand: "logger:log",

		transform: (_args) => ({
			level: _args[0] as string,
			message: _args[1] as string,
			context: _args[2] as Record<string, unknown>,
		}),
	},

	// Policy service
	{

		electronPattern: /^policy:(get|set|validate|enforce|check)$/,

		tauriCommand: "policy:handle",

		transform: (_args) => ({
			action: _args[0] as string,
			data: _args[1] as Record<string, unknown>,
		}),
	},

	// Signing service
	{

		electronPattern: /^sign:(sign|verify|generate|validate)$/,

		tauriCommand: "sign:handle",

		transform: (_args) => ({
			action: _args[0] as string,
			data: _args[1] as string,
			options: _args[2] as Record<string, unknown>,
		}),
	},

	// User data profiles service
	{

		electronPattern: /^userDataProfiles:(create|delete|update|get|list)$/,

		tauriCommand: "user_data:handle_profile",

		transform: (_args) => ({
			action: _args[0] as string,
			profileId: _args[1] as string,
			data: _args[2] as Record<string, unknown>,
		}),
	},

	// Local file system service
	{

		electronPattern:
			/^localFileSystem:(read|write|delete|exists|stat|readdir)$/,

		tauriCommand: "file:handle",

		transform: (_args) => ({
			action: _args[0] as string,
			path: _args[1] as string,
			data: _args[2] as string | Buffer,
		}),
	},
];

/**
 * Find matching Tauri command for an Electron IPC channel
 */
function mapElectronChannelToTauri(
	channel: string,
): { command: string; args: Record<string, unknown> } | null {

	for (const mapping of IPC_CHANNEL_MAPPINGS) {
		if (mapping.electronPattern.test(channel)) {
			const args = mapping.transform?.([]) ?? {};

			return { command: mapping.tauriCommand, args };
		}
	}

	return null;
}

/**
 * Extract channel-specific arguments for transformation
 */
function transformChannelArgs(
	channel: string,

	args: unknown[],
): Record<string, unknown> {

	for (const mapping of IPC_CHANNEL_MAPPINGS) {
		if (mapping.electronPattern.test(channel) && mapping.transform) {
			return mapping.transform(args);
		}
	}

	// Return args as-is if no mapping found
	return { args };
}

// ============================================================================
// IPC Renderer Implementation
// ============================================================================

// ============================================================================
// VS Code Binary IPC Protocol - Loopback Responder
// ============================================================================

/**
 * Minimal re-implementation of VS Code's serialize/deserialize for IPC messages.
 * Speaks the same binary protocol as ipc.js ChannelServer/ChannelClient.
 *
 * DataType enum: Undefined=0, String=1, Buffer=2, VSBuffer=3, Array=4, Object=5, Int=6
 * RequestType: Promise=100, PromiseCancel=101, EventListen=102, EventDispose=103
 * ResponseType: Initialize=200, PromiseSuccess=201, PromiseError=202, PromiseErrorObj=203, EventFire=204
 */

function SerializeIPC(Data: unknown): Uint8Array {

	const Parts: Uint8Array[] = [];

	function Write(Value: unknown): void {
		if (Value === undefined || Value === null) {
			Parts.push(new Uint8Array([0])); // Undefined
		} else if (typeof Value === "string") {
			const Encoded = new TextEncoder().encode(Value);

			Parts.push(new Uint8Array([1])); // String

			WriteVQL(Encoded.length);

			Parts.push(Encoded);
		} else if (Array.isArray(Value)) {
			Parts.push(new Uint8Array([4])); // Array

			WriteVQL(Value.length);

			for (const Item of Value) Write(Item);
		} else if (typeof Value === "number" && (Value | 0) === Value) {
			Parts.push(new Uint8Array([6])); // Int

			WriteVQL(Value);
		} else {
			const Encoded = new TextEncoder().encode(JSON.stringify(Value));

			Parts.push(new Uint8Array([5])); // Object

			WriteVQL(Encoded.length);

			Parts.push(Encoded);
		}
	}

	function WriteVQL(Value: number): void {
		const Bytes: number[] = [];

		let V = Value >>> 0;

		while (V > 0x7f) {
			Bytes.push((V & 0x7f) | 0x80);

			V >>>= 7;
		}

		Bytes.push(V & 0x7f);

		Parts.push(new Uint8Array(Bytes));
	}

	Write(Data);

	let Total = 0;

	for (const P of Parts) Total += P.length;

	const Result = new Uint8Array(Total);

	let Offset = 0;

	for (const P of Parts) {
		Result.set(P, Offset);

		Offset += P.length;
	}

	return Result;
}

function DeserializeIPC(Buffer: ArrayBuffer): unknown {

	const View = new Uint8Array(Buffer);

	let Position = 0;

	function ReadVQL(): number {
		let Value = 0;

		for (let N = 0; ; N += 7) {
			const Byte = View[Position++];

			Value |= (Byte & 0x7f) << N;

			if (!(Byte & 0x80)) return Value;
		}
	}

	function Read(): unknown {
		const Type = View[Position++];

		switch (Type) {
			case 0:
				return undefined;

			case 1: {
				const Length = ReadVQL();

				const DecodedText = new TextDecoder().decode(
					View.slice(Position, Position + Length),
				);

				Position += Length;

				return DecodedText;
			}

			case 2:
			case 3: {
				const Length = ReadVQL();

				const Buf = View.slice(Position, Position + Length);

				Position += Length;

				return Buf;
			}

			case 4: {
				const Length = ReadVQL();

				const Arr: unknown[] = [];

				for (let I = 0; I < Length; I++) Arr.push(Read());

				return Arr;
			}

			case 5: {
				const Length = ReadVQL();

				const DecodedText = new TextDecoder().decode(
					View.slice(Position, Position + Length),
				);

				Position += Length;

				return JSON.parse(DecodedText);
			}

			case 6:
				return ReadVQL();
		}
	}

	return Read();
}

/** Build a complete IPC message: serialize(header) + serialize(body) */
function BuildIPCMessage(Header: unknown, Body: unknown): Uint8Array {

	const H = SerializeIPC(Header);

	const B = SerializeIPC(Body);

	const Result = new Uint8Array(H.length + B.length);

	Result.set(H, 0);

	Result.set(B, H.length);

	return Result;
}

/** Parse an incoming IPC message into header + body */
function ParseIPCMessage(Buffer: ArrayBuffer): {

	Header: unknown;

	Body: unknown;
} {

	const View = new Uint8Array(Buffer);

	let Position = 0;

	function ReadVQL(): number {
		let Value = 0;

		for (let N = 0; ; N += 7) {
			const Byte = View[Position++];

			Value |= (Byte & 0x7f) << N;

			if (!(Byte & 0x80)) return Value;
		}
	}

	function Read(): unknown {
		const Type = View[Position++];

		switch (Type) {
			case 0:
				return undefined;

			case 1: {
				const Length = ReadVQL();

				const DecodedText = new TextDecoder().decode(
					View.slice(Position, Position + Length),
				);

				Position += Length;

				return DecodedText;
			}

			case 2:
			case 3: {
				const Length = ReadVQL();

				Position += Length;

				return View.slice(Position - Length, Position);
			}

			case 4: {
				const Length = ReadVQL();

				const Arr: unknown[] = [];

				for (let I = 0; I < Length; I++) Arr.push(Read());

				return Arr;
			}

			case 5: {
				const Length = ReadVQL();

				const DecodedText = new TextDecoder().decode(
					View.slice(Position, Position + Length),
				);

				Position += Length;

				return JSON.parse(DecodedText);
			}

			case 6:
				return ReadVQL();
		}
	}

	const Header = Read();

	const Body = Read();

	return { Header, Body };
}

// ============================================================================
// Channel → Tauri routing (binary IPC path)
// ============================================================================

/**
 * Map a VS Code ChannelClient `(channel, method)` pair to a Mountain
 * Tauri command name. Returns `null` when the pair should fall through
 * to the sync stub table in `getStubResponse`.
 *
 * The workbench reaches this code path when it invokes `getChannel(X)`
 * on its `MainProcessService` (bundled by VS Code, uses Electron-style
 * binary IPC). Without this routing, filesystem, storage, and
 * configuration ops all resolved to synthetic stubs - the explorer
 * showed nothing, search never left the workbench, and workspace
 * state was not persisted.
 *
 * Kept in lockstep with `Wind/Source/Service/Tauri/Main/Process/Service.ts`
 * and `Output/Source/Service/Tauri/Main/Process/Service.ts` ChannelRouteMap.
 */
function MapChannelMethodToTauri(
	Channel: string,

	Method: string,
): string | null {

	const Prefix = MapChannelToMountainPrefix(Channel);

	if (!Prefix) {
		return null;
	}

	return `${Prefix}:${Method}`;
}

function MapChannelToMountainPrefix(Channel: string): string | null {

	switch (Channel) {
		case "localFilesystem":
		case "localFileSystem":
			return "file";

		case "storage":
			return "storage";

		case "configuration":
			return "configuration";

		case "commands":
			return "commands";

		case "search":
			return "search";

		case "workspaces":
			return "workspaces";

		case "terminal":
			return "terminal";

		case "textFile":
			return "textFile";

		case "output":
			return "output";

		case "notification":
			return "notification";

		case "progress":
			return "progress";

		case "quickInput":
			return "quickInput";

		case "environment":
			return "environment";

		case "decorations":
			return "decorations";

		case "workingCopy":
			return "workingCopy";

		case "label":
			return "label";

		case "model":
			return "model";

		case "extensions":
		case "extensionManagement":
		case "extensionGallery":
			return "extensions";

		case "extensionHostStarter":
			return "extensionHostStarter";

		case "localPty":
			return "localPty";

		case "nativeHost":
			return "nativeHost";

		case "themes":
			return "themes";

		case "keybinding":
			return "keybinding";

		case "lifecycle":
			return "lifecycle";

		case "url":
			return "url";

		case "menubar":
			return "menubar";

		case "encryption":
			return "encryption";

		case "localGit":
			return "git";

		default:
			return null;
	}
}

/**
 * Mountain's `MountainIPCInvoke` expects a positional `Vec<Value>` in
 * the `params` field. VS Code's ChannelClient sends the single `arg`
 * object as the body - wrap it in a one-element array so the Mountain
 * handler receives the argument at index 0. Methods whose handler
 * takes no arguments collapse to `[]`.
 */
function CoerceTauriParameters(
	_Channel: string,

	_Method: string,

	Body: unknown,
): unknown[] {

	if (Body === undefined || Body === null) {
		return [];
	}

	if (Array.isArray(Body)) {
		return Body;
	}

	return [Body];
}

/**
 * Direct `MountainIPCInvoke` call that bypasses `invokeTauri`'s
 * named-record convention. Sends `{ method, params: [...] }` in the
 * shape Mountain's dispatcher expects. Used by the binary IPC bridge
 * where VS Code's ChannelClient has already produced the positional
 * argument list.
 */
async function InvokeMountainRaw<T>(
	Method: string,

	Parameters: unknown[],
): Promise<T> {

	const Invoke =
		(window as any).__TAURI__?.core?.invoke ??
		(window as any).__TAURI__?.invoke ??
		(window as any).TAURI?.invoke;

	if (typeof Invoke !== "function") {
		throw new Error(`Tauri invoke not available for method: ${Method}`);
	}

	return (await Invoke("MountainIPCInvoke", {
		method: Method,
		params: Parameters,
	})) as T;
}

// ============================================================================
// IPC Renderer Implementation
// ============================================================================

/**
 * IPC Renderer class that implements Electron's ipcRenderer API
 * with a built-in binary IPC loopback that speaks VS Code's ChannelClient protocol.
 */
class IPCRendererImpl implements IpcRenderer {

	// Track event listeners by channel
	listeners = new Map<
		string,

		Set<(event: IPCRendererEvent, ...args: unknown[]) => void>
	>();

	// Track reply handlers
	replyHandlers = new Map<number, SendToRequest>();

	replyCounter = 0;

	// Track once listeners
	onceListeners = new Map<
		string,

		Set<WeakRef<(event: IPCRendererEvent, ...args: unknown[]) => void>>
	>();

	/**
	 * Emit a vscode:message event to registered listeners (loopback)
	 */
	private emitMessage(Data: Uint8Array | ArrayBuffer): void {
		const Event: IPCRendererEvent = {
			sender: {} as IPCRendererEvent["sender"],

			senderId: 0,

			senderIsMainFrame: true,

			ports: [],
		};

		const Listeners = this.listeners.get("vscode:message");

		if (Listeners) {
			for (const Listener of Listeners) {
				try {
					Listener(Event, Data);
				} catch (Error) {}
			}
		}
	}

	/**
	 * Handle the VS Code binary IPC protocol (loopback responder).
	 * Parses incoming binary requests and sends back stub responses.
	 *
	 * Three response paths:
	 * 1. Routable channel (`localFilesystem`, `storage`, `configuration`):
	 *    invoke Tauri asynchronously, emit PromiseSuccess/PromiseError
	 *    from the callback with the real result.
	 * 2. Sync stub with data: emit PromiseSuccess with the stub value.
	 * 3. Sync stub with `__IPC_ERROR__<msg>` sentinel: emit PromiseError.
	 */
	private handleBinaryIPC(Buffer: ArrayBuffer): void {
		try {
			const { Header, Body } = ParseIPCMessage(Buffer);

			const HeaderArr = Header as number[];

			if (!Array.isArray(HeaderArr)) return;

			const Type = HeaderArr[0];

			// RequestType.Promise = 100
			if (Type === 100) {
				const RequestID = HeaderArr[1] as number;

				const ChannelName = HeaderArr[2] as string;

				const MethodName = HeaderArr[3] as string;

				const TauriCommand = MapChannelMethodToTauri(
					ChannelName,

					MethodName,
				);

				if (TauriCommand !== null) {
					// Routable channel: forward to Mountain via Tauri and
					// relay the real response through the binary IPC.
					const TauriParameters = CoerceTauriParameters(
						ChannelName,

						MethodName,

						Body,
					);

					InvokeMountainRaw(TauriCommand, TauriParameters)
						.then((Result) => {
							const Response = BuildIPCMessage(
								[201, RequestID],

								Result,
							);

							this.emitMessage(Response);
						})
						.catch((Error) => {
							const Message =
								Error instanceof Error
									? Error.message
									: String(Error);

							const Response = BuildIPCMessage(
								[202, RequestID],

								Message,
							);

							this.emitMessage(Response);
						});

					return;
				}

				const StubResponse = this.getStubResponse(
					ChannelName,

					MethodName,

					Body,
				);

				// Check for error sentinel - send PromiseError (202) instead
				if (
					typeof StubResponse === "string" &&
					StubResponse.startsWith("__IPC_ERROR__")
				) {
					const ErrorMessage = StubResponse.slice(13);

					// PromiseError format: [202, requestId], errorMessage
					const Response = BuildIPCMessage(
						[202, RequestID],

						ErrorMessage,
					);

					setTimeout(() => this.emitMessage(Response), 0);
				} else {
					// PromiseSuccess (201) + stub data
					const Response = BuildIPCMessage(
						[201, RequestID],

						StubResponse,
					);

					setTimeout(() => this.emitMessage(Response), 0);
				}
			}

			// RequestType.EventListen = 102
			else if (Type === 102) {
				const RequestID = HeaderArr[1] as number;

				const ChannelName = HeaderArr[2] as string;

				const EventName = HeaderArr[3] as string;

				// Event subscriptions don't need immediate response.
				// The server fires EventFire (204) when events occur.
			}
		} catch (Error) {}
	}

	/**
	 * Get a stub response for a channel method call.
	 * These stubs allow the workbench to initialize without a real main process.
	 */
	private getStubResponse(
		Channel: string,

		Method: string,

		_Args: unknown,
	): unknown {
		switch (Channel) {
			case "logger":
				// LoggerChannelClient: createLogger, log, setVisibility, etc.
				return undefined;

			case "policy":
				// PolicyChannelClient: listen, serialize
				if (Method === "serialize") return {};

				return undefined;

			case "sign":
				// SignService: sign, createNewMessage, validate
				return "";

			case "userDataProfiles":
				// UserDataProfilesService: various profile ops
				return undefined;

			case "keyboardLayout":
				// NativeKeyboardLayoutService: getKeyboardLayoutData
				if (Method === "getKeyboardLayoutData") {
					return {
						keyboardLayoutInfo: {
							model: "pc105",

							layout: "us",

							variant: "",

							options: "",

							rules: "",
						},

						keyboardMapping: {},
					};
				}

				return undefined;

			// `storage` and `configuration` channels: routed live via
			// `MapChannelMethodToTauri` so the workbench persists UI state
			// and settings through Mountain instead of an in-memory stub.
			case "sharedProcess":
				// SharedProcessService: when, dispose
				return undefined;

			// NOTE: `localFilesystem`, `storage`, `configuration` used to
			// return sentinel stubs here. They are now routed live to
			// Mountain via `MapChannelMethodToTauri` in `handleBinaryIPC`
			// so the explorer, search, settings, and workspace-storage
			// paths reach the real filesystem instead of receiving a
			// synthetic FileNotFound.

			default:
				return undefined;
		}
	}

	/**
	 * Send message to main process
	 */
	send(channel: string, ...args: unknown[]): void {
		// Handle VS Code binary IPC protocol
		if (channel === "vscode:hello") {
			// The ChannelClient waits for Initialize (type 200) response.
			// Send it asynchronously so the listener is registered first.
			setTimeout(() => {
				const InitMessage = BuildIPCMessage([200], undefined);

				this.emitMessage(InitMessage);
			}, 0);

			return;
		}

		if (channel === "vscode:message") {
			// Binary IPC message from workbench → parse and respond
			const Buffer = args[0];

			if (Buffer instanceof ArrayBuffer || ArrayBuffer.isView(Buffer)) {
				const AB =
					Buffer instanceof ArrayBuffer
						? Buffer
						: (Buffer as Uint8Array).buffer;

				this.handleBinaryIPC(AB);
			}

			return;
		}

		// Known no-op channels - log and drop (no Tauri command exists)
		if (
			channel === "vscode:createSharedProcessChannelConnection" ||
			channel === "vscode:toggleDevTools" ||
			channel === "vscode:reloadWindow" ||
			channel === "vscode:reportUnresponsive" ||
			channel === "vscode:openDevTools" ||
			channel.startsWith("vscode:")
		) {
			return;
		}

		// Map Electron channel to Tauri command
		const mapping = mapElectronChannelToTauri(channel);

		if (mapping) {
			// Use mapped Tauri command with transformed args
			const tauriArgs = transformChannelArgs(channel, args);

			sendTauri(mapping.command, tauriArgs);
		} else {
			// Unmapped non-vscode channel - log warning instead of calling
			// non-existent ipc:send Tauri command
		}
	}

	/**
	 * Synchronous send - polyfilled as async with warning
	 */
	sendSync(_channel: string, ..._args: unknown[]): unknown {
		return undefined;
	}

	/**
	 * Invoke main process and get response
	 */
	async invoke<T = unknown>(channel: string, ...args: unknown[]): Promise<T> {
		// Map Electron channel to Tauri command
		const mapping = mapElectronChannelToTauri(channel);

		if (mapping) {
			const tauriArgs = transformChannelArgs(channel, args);

			return await invokeTauri<T>(mapping.command, tauriArgs);
		}

		// Unmapped channel - return undefined instead of calling
		// non-existent ipc:invoke Tauri command
		return undefined as T;
	}

	/**
	 * Register event listener
	 */
	on(
		channel: string,

		listener: (event: IPCRendererEvent, ...args: unknown[]) => void,
	): this {
		if (!this.listeners.has(channel)) {
			this.listeners.set(channel, new Set());
		}

		this.listeners.get(channel)!.add(listener);

		// Also register with Tauri for main→renderer communication
		this.registerTauriListener(channel, listener);

		return this;
	}

	/**
	 * Register one-time event listener
	 */
	once(
		channel: string,

		listener: (event: IPCRendererEvent, ...args: unknown[]) => void,
	): this {
		if (!this.onceListeners.has(channel)) {
			this.onceListeners.set(channel, new Set());
		}

		this.onceListeners.get(channel)!.add(new WeakRef(listener));

		// Create wrapper that removes listener after first call
		const wrappedListener = (
			_event: IPCRendererEvent,
			...args: unknown[]
		) => {
			listener(_event, ...args);

			this.removeListener(channel, wrappedListener);
		};

		this.on(channel, wrappedListener);

		return this;
	}

	/**
	 * Remove specific listener
	 */
	removeListener(
		channel: string,

		listener: (event: IPCRendererEvent, ...args: unknown[]) => void,
	): this {
		const channelListeners = this.listeners.get(channel);

		if (channelListeners) {
			channelListeners.delete(listener);

			if (channelListeners.size === 0) {
				this.listeners.delete(channel);
			}
		}

		return this;
	}

	/**
	 * Remove all listeners for a channel
	 */
	removeAllListeners(channel?: string): this {
		if (channel) {
			this.listeners.delete(channel);
		} else {
			this.listeners.clear();
		}

		return this;
	}

	/**
	 * Client-side request-reply pattern (sendTo + onReply)
	 */
	sendTo(channel: string, args: unknown[], callback: ReplyHandler): void {
		const requestId = ++this.replyCounter;

		const request: SendToRequest = {
			channel,

			args,

			callback,

			timestamp: Date.now(),
		};

		this.replyHandlers.set(requestId, request);

		this.invoke(channel, ...args)
			.then((response) => {
				const handler = this.replyHandlers.get(requestId);

				if (handler) {
					handler.callback(response);

					this.replyHandlers.delete(requestId);
				}
			})
			.catch((error) => {
				const handler = this.replyHandlers.get(requestId);

				if (handler) {
					handler.callback({ error: error.message });

					this.replyHandlers.delete(requestId);
				}
			});
	}

	/**
	 * Register reply handler for sendTo pattern
	 */
	onReply(channel: string, handler: ReplyHandler): void {
		this.on(channel, (_event, ...args) => {
			handler(args[0]);
		});
	}

	/**
	 * Helper method to register listener with Tauri
	 */
	private registerTauriListener(
		_channel: string,

		_listener: (event: IPCRendererEvent, ...args: unknown[]) => void,
	): void {
		// Note: Full event listener registration requires Tauri event system
		// This is a placeholder - actual implementation depends on Tauri setup
	}

	/**
	 * Cleanup method to remove all listeners
	 */
	cleanup(): void {
		this.listeners.clear();

		this.onceListeners.clear();

		this.replyHandlers.clear();
	}
}

// ============================================================================
// Singleton Instance
// ============================================================================

let ipcRendererInstance: IPCRendererImpl | null = null;

/**
 * Get or create the IPC renderer singleton
 */
export function getIPCRenderer(): IpcRenderer {

	if (!ipcRendererInstance) {
		ipcRendererInstance = new IPCRendererImpl();
	}

	return ipcRendererInstance;
}

// ============================================================================
// Installation
// ============================================================================

/**
 * Install the IPC renderer shim into window.vscode.ipcRenderer
 */
export function installIPCRendererShim(): void {

	if (typeof window === "undefined") {
		return;
	}

	// Prevent double installation
	if (
		(window as unknown as { __IPC_RENDERER_SHIM_INSTALLED__?: boolean })
			.__IPC_RENDERER_SHIM_INSTALLED__
	) {
		return;
	}

	(
		window as unknown as { __IPC_RENDERER_SHIM_INSTALLED__: boolean }
	).__IPC_RENDERER_SHIM_INSTALLED__ = true;

	// Create IPC renderer instance
	const ipcRenderer = getIPCRenderer();

	// Attach to window.vscode if available
	if (
		typeof (window as unknown as { vscode?: Record<string, unknown> })
			.vscode !== "undefined"
	) {
		(
			window as unknown as { vscode?: { ipcRenderer?: IpcRenderer } }
		).vscode!.ipcRenderer = ipcRenderer;
	}

	// Also make available globally for easier access
	(window as unknown as { __IPC_RENDERER__?: IpcRenderer }).__IPC_RENDERER__ =
		ipcRenderer;
}

// ============================================================================
// Exports
// ============================================================================

export { IPCRendererImpl as IPCRendererClass };

export default {

	install: installIPCRendererShim,

	get: getIPCRenderer,
};

// Auto-install on import
if (typeof window !== "undefined") {

	installIPCRendererShim();
}
