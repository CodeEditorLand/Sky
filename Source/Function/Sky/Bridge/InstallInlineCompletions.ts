/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallInlineCompletions.ts: registers the Monaco inline-completions provider that forwards ghost-text requests and their lifecycle to Mountain.
 *
 * @module Bridge/InstallInlineCompletions
 *
 * ## Contract
 *
 * - In a non-native shell, `InstallInlineCompletions({ GetServices, Invoke }) -> Promise<void>`: registers a provider for `{ exclusive: false, language: "*" }` on `Services.LanguageFeatures.inlineCompletionsProvider`; when that service or its `register` is absent at install, retries once on the next workbench readiness event (`cel:services-ready` / `cel:workbench-ready`).
 * - Under native extension-host RPC (`IsNativeExtensionHostRPC()` true), `NativeExtensionHostOwnsInlineCompletions` is true and the wildcard provider registration is skipped: Cocoon raw-relays the StockRenderer `MainThreadLanguageFeatures.$registerInlineCompletionsSupport` and `$emitInlineCompletionsChange` frames to the stock renderer, so the stock `MainThreadLanguageFeatures` owns inline completions and its refresh events. The unification-state relay below still runs in both modes because it carries workbench experiment state to Cocoon, not a provider registration.
 * - `provideInlineCompletions(<Model>, <Position>, <Context>, <Token>)`: invokes `MountainIPCInvoke` with method `language:provideInlineCompletions` and one positional `{ uri, position: { line, character }, context: { triggerKind, selectedSuggestionInfo, requestId }, requestId }` (0-based line and character). A unique `requestId` is minted and `language:cancelRequest` is sent when the token cancels; Mountain binds the context `requestId` around the provider forward so the in-flight ghost-text request is cancelled.
 * - `MUST` preserve the extHost list/item identifiers (`pid`, `idx`) and the `_providerHandle` Mountain annotated on each item on the returned Monaco `InlineCompletions`/items so `disposeInlineCompletions`, `handleItemDidShow`, `handlePartialAccept`, `handleEndOfLifetime`, `handleRejection`, `setModelId` and `setProviderOption` can address the exact extension-host provider list.
 * - `disposeInlineCompletions(completions, reason)` MUST forward `language:freeInlineCompletionsList` with `{ handle, pid, reason }`; the `handle*` callbacks MUST forward `language:handleInlineCompletionDidShow`/`PartialAccept`/`EndOfLifetime`/`Rejection`; `setModelId`/`setProviderOption` MUST forward `language:handleInlineCompletionSetCurrentModelId`/`SetProviderOption` using the last observed provider handle.
 * - `handleEndOfLifetime` MUST translate a Monaco `supersededBy` item into the extHost `{ pid, idx }` reference while passing the numeric `kind` through.
 * - MUST wrap `insertText` as `{ snippet }` only when the item has `isSnippet === true`; otherwise pass the raw text so `$` and `\` stay literal.
 * - Refuses a model with no URI: returns `{ items: [] }` (mechanism: `if (!URI)` guard).
 * - When `__CEL_SERVICES__.InlineCompletionsUnification` (alias `InlineCompletionsUnificationService`) is exposed, its `state` is sent to Cocoon as `ExtHostLanguageFeatures$acceptInlineCompletionsUnificationState` on install and on every `onDidStateChange`; a `cel:inline-completions:unification-state` DOM event `{ state }` is also relayed. This carries the workbench's real experiment-assignment state, while Mountain's `SendInlineCompletionsUnificationState` pushes a config-derived state on `chat.extensionUnification.enabled` updates.
 *
 * ## Limits
 *
 * - Native extension-host RPC registers no Sky inline-completions provider; the stock renderer's registered inline-completion providers serve requests and refresh. The wildcard provider is an explicit non-native fallback only.
 * - Any provide invoke failure resolves `{ items: [] }`; a registration throw is swallowed. Lifecycle notifications are fire-and-forget and a failed send is ignored.
 * - The list-level `commands`, `enableForwardStability`, `suppressSuggestions`, `keepOnSelectionChange` and `pid`/`_providerHandle` fields are forwarded when Mountain's reply carries them (Mountain's `language:provideInlineCompletions` wrapper forwards the whole annotated reply). List-level `commands` entries are normalized to Monaco's `{ command, icon }` shape and a per-item command is normalized to `{ id, title, ... }` whether Mountain sent the vanilla API shape or the extHost `ICommandDto`.
 * - `setModelId`/`setProviderOption` use the last provider handle observed in a provide response; only the latest issued provide request may update that handle, so an out-of-order older response cannot regress it. Before any response they are ignored because Monaco's wildcard provider has no per-extension handle.
 * - A cancelled request still discards the eventual response; Mountain cancels the sidecar forward through `language:cancelRequest` rather than the renderer aborting the invoke.
 * - The unification-state relay is best-effort: a missing service is retried on workbench readiness events, a failed `cocoon:notify` is ignored, and a state that is not an object is skipped.
 */

import { MintRequestID } from "@codeeditorland/common/Target/Function/Identity.js";
import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import { SkyLanguageFeaturesAdapter } from "../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";
import { OnServicesReady } from "./ServiceReadiness.js";
import { CelServiceKey, ReadCelService } from "./Services.Registry.js";

/** Register the non-native fallback wildcard inline-completions provider. */
export default async (Dependencies: {
	GetServices: () => Record<string, unknown> | null;

	Invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

	RegisterCleanup?: (Cleanup: () => void) => void;
}): Promise<void> => {
	const { GetServices, Invoke, RegisterCleanup } = Dependencies;

	/** Stock `MainThreadLanguageFeatures` owns inline completions under native RPC. */
	const NativeExtensionHostOwnsInlineCompletions =
		SkyLanguageFeaturesAdapter.NativeExtensionHostOwns();

	// Wildcard selector: match every language so every extension's
	// registered inline completion provider is reachable regardless of
	// which language is active. VS Code's workbench uses the same pattern
	// internally for Copilot's `InlineCompletionItem` bridge.
	const Selector = { exclusive: false, language: "*" };

	/**
	 * The disposable returned by the inline-completions registry, retained for
	 * the page's lifetime so the workbench's GC-based disposable tracker does
	 * not report it as leaked and disposed when the bridge tears down.
	 */
	let Registration: { dispose?: () => void } | undefined;

	/** Dispose the retained registration once. */
	const DisposeRegistration = (): void => {
		try {
			Registration?.dispose?.();
		} catch {
			/* the registry may already be torn down */
		}

		Registration = undefined;
	};

	let LastProviderHandle: number | undefined;

	/** The most recently issued provide request; older responses cannot update the handle. */
	let LatestRequestID: string | undefined;

	/** Normalizes one command DTO to the workbench `Command` shape. */
	const NormalizeCommand = (Raw: any): any => {
		if (!Raw || typeof Raw !== "object") return undefined;

		if (typeof Raw.id === "string") return Raw;

		if (typeof Raw.command === "string") {
			return {
				...Raw,

				id: Raw.command,

				title: typeof Raw.title === "string" ? Raw.title : Raw.command,
			};
		}

		return Raw;
	};

	/** Normalizes one list-level `commands` entry to `{ command, icon }`. */
	const NormalizeCompletionCommand = (Raw: any): any => {
		if (!Raw || typeof Raw !== "object") return undefined;

		if (Raw.command && typeof Raw.command === "object") {
			return { ...Raw, command: NormalizeCommand(Raw.command) };
		}

		const Command = NormalizeCommand(Raw);

		return Command ? { command: Command, icon: Raw.icon } : undefined;
	};

	/** A unique request id for `language:cancelRequest`. */
	const NextRequestID = (): string => `sky-inline-${MintRequestID()}`;

	/** Reads the provider handle Mountain annotated on a reply or item. */
	const ProviderHandleOf = (Value: any): number | undefined => {
		const Raw = Value?._providerHandle ?? Value?.providerHandle;

		if (typeof Raw === "number" && Number.isFinite(Raw)) return Raw;

		if (typeof Raw === "string" && /^\d+$/.test(Raw)) return Number(Raw);

		return undefined;
	};

	/** Fire-and-forget Mountain IPC call for lifecycle notifications. */
	const InvokeNotification = (
		Method: string,

		Payload: Record<string, unknown>,
	): void => {
		void Invoke("MountainIPCInvoke", {
			method: Method,
			params: [Payload],
		}).catch(() => {});
	};

	/** The list pid, preferring the list object and falling back to its items. */
	const ListPIDOf = (Completions: any, Item?: any): any => {
		if (typeof Completions?._pid === "number") return Completions._pid;

		if (typeof Item?._pid === "number") return Item._pid;

		if (typeof Item?.pid === "number") return Item.pid;

		const First = Array.isArray(Completions?.items)
			? Completions.items[0]
			: undefined;

		if (typeof First?._pid === "number") return First._pid;

		if (typeof First?.pid === "number") return First.pid;

		return undefined;
	};

	/** The item index, preferring the item's private index. */
	const ItemIdxOf = (Item: any): any =>
		typeof Item?._idx === "number" ? Item._idx : Item?.idx;

	/** Translates a Monaco end-of-life reason for the extHost adapter. */
	const EndOfLifetimeReasonOf = (Reason: any): any => {
		if (Reason === null || typeof Reason !== "object") {
			return Reason ?? { kind: 0 };
		}

		const Output: Record<string, unknown> = { ...Reason };

		const Superseded = Reason.supersededBy;

		if (Superseded && typeof Superseded === "object") {
			Output["supersededBy"] = {
				idx: ItemIdxOf(Superseded),

				pid: ListPIDOf(Superseded, Superseded),
			};
		}

		return Output;
	};

	const Provider = {
		/**
		 * Called by Monaco when the cursor is idle and inline ghost
		 * text should be shown. Forwards to Mountain which dispatches
		 * to the Cocoon-side registered provider(s).
		 */
		async provideInlineCompletions(
			Model: unknown,

			Position: unknown,

			Context: unknown,

			Token: unknown,
		) {
			const TokenAny = Token as any;

			if (TokenAny?.isCancellationRequested) {
				return { items: [] };
			}

			const URI =
				(Model as any)?.uri?.toString?.() ?? (Model as any)?.uri ?? "";

			// 0-based
			const Line = ((Position as any)?.lineNumber ?? 1) - 1;

			// 0-based
			const Character = ((Position as any)?.column ?? 1) - 1;

			if (!URI) return { items: [] };

			const RequestID = NextRequestID();

			LatestRequestID = RequestID;

			const Payload = {
				context: {
					requestId: RequestID,

					selectedSuggestionInfo: (Context as any)
						?.selectedSuggestionInfo,

					triggerKind: (Context as any)?.triggerKind ?? 0,
				},

				position: {
					character: Character,

					line: Line,
				},

				requestId: RequestID,

				uri: URI,
			};

			let Subscription: any = null;

			try {
				if (typeof TokenAny?.onCancellationRequested === "function") {
					try {
						Subscription = TokenAny.onCancellationRequested(
							(): void => {
								void Invoke("MountainIPCInvoke", {
									method: "language:cancelRequest",
									params: [{ requestId: RequestID }],
								}).catch(() => {});
							},
						);
					} catch {
						/* token shape differs - cancellation is best effort */
					}
				}

				const Response = (await Invoke("MountainIPCInvoke", {
					method: "language:provideInlineCompletions",
					params: [Payload],
				})) as
					| {
							items?: unknown[];

							pid?: number;

							commands?: unknown[];

							enableForwardStability?: boolean;

							suppressSuggestions?: boolean;

							keepOnSelectionChange?: boolean;
					  }
					| null
					| undefined;

				if (TokenAny?.isCancellationRequested) {
					return { items: [] };
				}

				const RawItems = Array.isArray(Response?.items)
					? (Response!.items as any[])
					: [];

				const Mapped = RawItems.map((Item: any) => {
					// Only wrap as { snippet } when the provider explicitly
					// marks it as a snippet. Wrapping every completion as a
					// snippet causes literal `$` and `\` characters to be
					// interpreted as snippet syntax, corrupting completions.
					const RawText =
						typeof Item?.insertText === "string"
							? Item.insertText
							: typeof Item?.text === "string"
								? Item.text
								: "";

					const InsertText =
						Item?.isSnippet === true
							? { snippet: RawText }
							: RawText;

					return {
						_idx: Item?.idx,

						_pid: Item?.pid,

						_providerHandle: ProviderHandleOf(Item),

						command: NormalizeCommand(Item?.command),

						completeBracketPairs: false,

						insertText: InsertText,

						range: Item?.range,
					};
				});

				const PID =
					typeof Response?.pid === "number"
						? Response.pid
						: RawItems.find(
								(Item: any) => typeof Item?.pid === "number",
							)?.pid;

				const Handle =
					ProviderHandleOf(RawItems[0]) ?? ProviderHandleOf(Response);

				if (Handle !== undefined && RequestID === LatestRequestID) {
					LastProviderHandle = Handle;
				}

				const Result: Record<string, unknown> = { items: Mapped };

				if (typeof PID === "number") Result["_pid"] = PID;

				if (Handle !== undefined) Result["_providerHandle"] = Handle;

				if (Array.isArray(Response?.commands)) {
					Result["commands"] = Response.commands
						.map(NormalizeCompletionCommand)
						.filter(Boolean);
				}

				if (typeof Response?.enableForwardStability === "boolean") {
					Result["enableForwardStability"] =
						Response.enableForwardStability;
				}

				if (typeof Response?.suppressSuggestions === "boolean") {
					Result["suppressSuggestions"] =
						Response.suppressSuggestions;
				}

				if (typeof Response?.keepOnSelectionChange === "boolean") {
					Result["keepOnSelectionChange"] =
						Response.keepOnSelectionChange;
				}

				return Result;
			} catch {
				return { items: [] };
			} finally {
				try {
					Subscription?.dispose?.();
				} catch {
					/* listener may already be disposed */
				}
			}
		},

		/** Forwards the list disposal to the extension host cache. */
		disposeInlineCompletions(Completions: any, Reason: any) {
			const Handle = ProviderHandleOf(Completions) ?? LastProviderHandle;

			const PID = ListPIDOf(Completions);

			if (Handle === undefined || typeof PID !== "number") return;

			InvokeNotification("language:freeInlineCompletionsList", {
				handle: Handle,

				pid: PID,

				reason: Reason ?? { kind: "other" },
			});
		},

		/** Forwards an item-shown telemetry callback to the extension host. */
		handleItemDidShow(
			Completions: any,

			Item: any,

			UpdatedInsertText: any,

			_EditDeltaInfo?: any,
		) {
			const Handle =
				ProviderHandleOf(Completions) ??
				ProviderHandleOf(Item) ??
				LastProviderHandle;

			const PID = ListPIDOf(Completions, Item);

			const Idx = ItemIdxOf(Item);

			if (
				Handle === undefined ||
				typeof PID !== "number" ||
				typeof Idx !== "number"
			) {
				return;
			}

			InvokeNotification("language:handleInlineCompletionDidShow", {
				handle: Handle,

				idx: Idx,

				pid: PID,

				updatedInsertText: UpdatedInsertText,
			});
		},

		/** Forwards a partial-accept callback to the extension host. */
		handlePartialAccept(
			Completions: any,

			Item: any,

			AcceptedCharacters: any,

			Info: any,
		) {
			const Handle =
				ProviderHandleOf(Completions) ??
				ProviderHandleOf(Item) ??
				LastProviderHandle;

			const PID = ListPIDOf(Completions, Item);

			const Idx = ItemIdxOf(Item);

			if (
				Handle === undefined ||
				typeof PID !== "number" ||
				typeof Idx !== "number"
			) {
				return;
			}

			InvokeNotification(
				"language:handleInlineCompletionPartialAccept",

				{
					acceptedCharacters: AcceptedCharacters,

					handle: Handle,

					idx: Idx,

					info: Info,

					pid: PID,
				},
			);
		},

		/** Forwards the end-of-lifetime callback to the extension host. */
		handleEndOfLifetime(
			Completions: any,

			Item: any,

			Reason: any,

			_LifetimeSummary?: any,
		) {
			const Handle =
				ProviderHandleOf(Completions) ??
				ProviderHandleOf(Item) ??
				LastProviderHandle;

			const PID = ListPIDOf(Completions, Item);

			const Idx = ItemIdxOf(Item);

			if (
				Handle === undefined ||
				typeof PID !== "number" ||
				typeof Idx !== "number"
			) {
				return;
			}

			InvokeNotification(
				"language:handleInlineCompletionEndOfLifetime",

				{
					handle: Handle,

					idx: Idx,

					pid: PID,

					reason: EndOfLifetimeReasonOf(Reason),
				},
			);
		},

		/** Forwards the rejection callback to the extension host. */
		handleRejection(Completions: any, Item: any) {
			const Handle =
				ProviderHandleOf(Completions) ??
				ProviderHandleOf(Item) ??
				LastProviderHandle;

			const PID = ListPIDOf(Completions, Item);

			const Idx = ItemIdxOf(Item);

			if (
				Handle === undefined ||
				typeof PID !== "number" ||
				typeof Idx !== "number"
			) {
				return;
			}

			InvokeNotification(
				"language:handleInlineCompletionRejection",

				{
					handle: Handle,

					idx: Idx,

					pid: PID,
				},
			);
		},

		/** Forwards the current model id to the last used provider. */
		async setModelId(ModelID: any) {
			if (LastProviderHandle === undefined) return;

			InvokeNotification(
				"language:handleInlineCompletionSetCurrentModelId",

				{
					handle: LastProviderHandle,

					modelId: ModelID,
				},
			);
		},

		/** Forwards a provider option change to the last used provider. */
		async setProviderOption(OptionID: any, ValueID: any) {
			if (LastProviderHandle === undefined) return;

			InvokeNotification(
				"language:handleInlineCompletionSetProviderOption",

				{
					handle: LastProviderHandle,

					optionId: OptionID,

					valueId: ValueID,
				},
			);
		},
	};

	/** Register the provider once; returns `false` when the service is not ready. */
	const TryRegisterProvider = (): boolean => {
		const LanguageFeatures = ReadCelService<any>(
			CelServiceKey.LanguageFeatures,

			GetServices(),
		);

		if (!LanguageFeatures?.inlineCompletionsProvider?.register) {
			return false;
		}

		try {
			Registration = LanguageFeatures.inlineCompletionsProvider.register(
				Selector,

				Provider,
			);

			return true;
		} catch {
			// Registration may throw if the service is in a torn-down state.
			return false;
		}
	};

	if (!NativeExtensionHostOwnsInlineCompletions) {
		if (!TryRegisterProvider()) {
			OnServicesReady(() => {
				TryRegisterProvider();
			});
		}

		if (typeof RegisterCleanup === "function") {
			RegisterCleanup(DisposeRegistration);
		} else if (typeof window !== "undefined") {
			window.addEventListener("pagehide", DisposeRegistration, {
				once: true,
			});
		}
	}

	// ===== Inline-completions unification state relay =====
	//
	// Contract: when `__CEL_SERVICES__.InlineCompletionsUnification` (alias
	// `InlineCompletionsUnificationService`) is exposed, its `state`
	// (`{ codeUnification, modelUnification, extensionUnification,
	// expAssignments }`) is sent to Cocoon as
	// `ExtHostLanguageFeatures$acceptInlineCompletionsUnificationState` on
	// install and on every `onDidStateChange`. A
	// `cel:inline-completions:unification-state` DOM event `{ state }` is
	// relayed the same way.
	//
	// Limits: a missing service is retried once on `cel:services-ready`; a
	// failed `cocoon:notify` is ignored; a state that is not an object is
	// skipped.
	let UnificationAttached = false;

	/** Sends the workbench unification state to Cocoon. */
	const SendUnificationState = (State: any): void => {
		if (!State || typeof State !== "object") return;

		try {
			void Invoke("MountainIPCInvoke", {
				method: Channel.CocoonNotify,
				params: [
					"ExtHostLanguageFeatures$acceptInlineCompletionsUnificationState",
					State,
				],
			}).catch(() => {});
		} catch {
			/* swallow - reverse bridge may be unavailable */
		}
	};

	/** Attaches the unification-state relay once the service is exposed. */
	const AttachUnificationRelay = (): void => {
		if (UnificationAttached) return;

		const Service =
			ReadCelService<any>(
				CelServiceKey.InlineCompletionsUnification,

				GetServices(),
			) ??
			ReadCelService<any>(
				CelServiceKey.InlineCompletionsUnificationService,

				GetServices(),
			);

		if (!Service) return;

		UnificationAttached = true;

		try {
			SendUnificationState(Service.state);

			Service.onDidStateChange?.(() => {
				SendUnificationState(Service.state);
			});
		} catch {
			/* state service is not readable */
		}
	};

	AttachUnificationRelay();

	OnServicesReady(
		() => {
			AttachUnificationRelay();
		},

		{ Once: false },
	);

	if (typeof window !== "undefined" && window.addEventListener) {
		window.addEventListener(
			"cel:inline-completions:unification-state",

			(Event: any) => {
				SendUnificationState(Event?.detail?.state ?? Event?.detail);
			},
		);
	}
};
