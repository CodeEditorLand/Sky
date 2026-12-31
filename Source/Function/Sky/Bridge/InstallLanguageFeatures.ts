/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures.ts: registers Monaco language-feature providers that forward to Mountain IPC.
 *
 * @module Bridge/InstallLanguageFeatures
 *
 * ## Contract
 *
 * - `InstallLanguageFeatures({ GetServices, Invoke }) -> Promise<void>`:
 *   in a non-native shell (`IsNativeExtensionHostRPC()` false), registers
 *   wildcard (`{ exclusive: false, language: "*" }`) providers on the
 *   `__CEL_SERVICES__.LanguageFeatures` registries (hover, completion,
 *   definition/type-definition/declaration/implementation, references,
 *   document symbols, code actions, code lenses, document/range/multi-range/
 *   on-type formatting, rename + prepare rename, inlay hints, folding ranges,
 *   full/range semantic tokens, signature help, selection ranges, linked
 *   editing, document + multi-document highlights, document links, document
 *   colors + color presentations, document drop edits, document paste edits
 *   (prepare + paste edits), inline values, evaluatable expressions, new
 *   symbol names, structural diff, workspace symbols and — when the workbench
 *   exposes the module registries — call hierarchy and type hierarchy).
 *   Workspace symbols register on the separate provider-only
 *   `__CEL_SERVICES__.WorkspaceSymbolProviderRegistry` via
 *   `register(provider)` (one argument), not on `ILanguageFeaturesService`;
 *   when no provider registry is exposed at install it retries once on
 *   `cel:services-ready`.
 * - Under native extension-host RPC (`IsNativeExtensionHostRPC()` true),
 *   `NativeExtensionHostOwnsLanguageFeatures` is true and the installer
 *   returns before creating any provider or registration. Cocoon's ownership
 *   policy raw-relays every StockRenderer `MainThreadLanguageFeatures`
 *   `$register*` and `$emit*` frame to the stock renderer, so the stock
 *   `MainThreadLanguageFeatures` is the single owner of all 35 extension
 *   provider registrations and all nine provider-refresh events
 *   (`$emitCodeLensEvent`, `$emitDocumentSemanticTokensEvent`,
 *   `$emitDocumentRangeSemanticTokensEvent`, `$emitFoldingRangeEvent`,
 *   `$emitInlayHintsEvent`, `$emitInlineValuesEvent`,
 *   `$emitInlineCompletionsChange`, `$emitInlineCompletionModelInfoChange`,
 *   `$emitInlineCompletionProviderOptionsChange`). The wildcard providers are
 *   an explicit non-native fallback only; registering them under native RPC
 *   would duplicate every provider and leave them stale because those emit
 *   frames never reach Mountain.
 * - Every wildcard registration goes through the unified ownership ledger:
 *   `GlobalProviderRegistrationBroker.ReplaceLanguageFeature` (the generated
 *   adapter over `ObjectOwnershipRegistry`, mirroring Rust
 *   `Hosted::Registration::Broker`) keys `registry:<RegistryKey>` under the
 *   `language-provider` family with owner `Sky/Bridge`. Same-owner replace
 *   keeps a bridge re-install idempotent while a different owner is refused;
 *   a refused registration records `BridgeServiceCallFailed` and skips the
 *   workbench register call.
 * - Each provider calls `MountainIPCInvoke` with one positional payload
 *   `{ uri, position: { line, character }, requestId, ... }` where `line` and
 *   `character` are zero-based (converted from Monaco's one-based position).
 *   The provider channels are `language:provide*` / `language:prepare*` /
 *   `language:resolve*` / `language:release*` and are handled by Mountain's
 *   `WindServiceHandlers::LanguageFeatures` bridge.
 * - The document-symbol provider retries an empty reply on a bounded backoff
 *   (up to ~11.8 s for non-plaintext languages, ~3 s for plaintext/unknown;
 *   stopping on the first non-empty result or cancellation) because the first
 *   `language:provideDocumentSymbols` request after opening a file can answer
 *   `null` before the document delta or the language provider is ready (and a
 *   cold language extension can take several seconds to activate); quick
 *   outline otherwise caches an empty outline for the model version.
 * - Paste/drop data-transfer DTOs embed each file item's bytes as base64
 *   (`fileData.data`) so Mountain can answer `$resolvePasteFileData` /
 *   `$resolveDocumentOnDropFileData`; the extHost callback reads the revived
 *   `VSBuffer.buffer` while the provider runs.
 * - Semantic-token replies carry `_providerHandle`; the provider remembers
 *   `resultId -> handle` and its `releaseDocumentSemanticTokens(resultId)`
 *   forwards `language:releaseDocumentSemanticTokens` with the numeric result
 *   id. Range semantic tokens have no release callback in the extHost.
 * - Semantic-token result ids stay strings: the extHost adapter id is scoped
 *   as `${handle}:${id}` for full tokens (range tokens keep `"0"`). The
 *   full-document provider validates Monaco's `lastResultId` against the last
 *   result id returned for that document and forwards the unscoped numeric
 *   adapter id as `previousResultId` (a string) on
 *   `language:provideSemanticTokens`; Mountain threads it to Cocoon
 *   `$provideDocumentSemanticTokens(handle, resource, previousResultId,
 *   token)`, whose compiled extHost adapter expects a number (Cocoon coerces
 *   the string). A mismatched or unknown `lastResultId` is sent without a
 *   previous result id, so the request is a full refresh instead of an
 *   invalid incremental request.
 * - Semantic-token state machine per document (full) and per document+range
 *   (range): `TokensRequested(previousResultId) -> Provided(resultId/tokens)
 *   -> Cached`. `TokensRequested` records the validated previous result id;
 *   `Provided` stores the reply's result id and normalized tokens; `Cached`
 *   retains them so the next request's `previousResultId` must equal the last
 *   returned result id for that document/range (otherwise the entry is
 *   ignored and a full request is issued). `releaseDocumentSemanticTokens`
 *   drops the matching cached entry.
 * - Range semantic tokens forward zero-based `{ start: { line, character },
 *   end: { line, character } }` plus the cached `previousResultId` (when any)
 *   on `language:provideDocumentRangeSemanticTokens`. The compiled extHost
 *   range method `$provideDocumentRangeSemanticTokens(handle, resource, range,
 *   token)` takes no previous result id and always answers result id `0`, so
 *   Mountain does not append it to the extHost argument vector.
 * - Call/type hierarchy providers preserve the extHost `_sessionId`/`_itemId`
 *   fields, stamp `_providerHandle` on roots and traversed items, and send
 *   `language:prepareCallHierarchy`, `language:provideCallHierarchyIncomingCalls`,
 *   `language:provideCallHierarchyOutgoingCalls`, `language:prepareTypeHierarchy`,
 *   `language:provideTypeHierarchySupertypes` and
 *   `language:provideTypeHierarchySubtypes`; `prepare*` returns
 *   `{ roots, dispose }` where dispose releases each root's `_sessionId`
 *   through `language:releaseCallHierarchy`/`language:releaseTypeHierarchy`.
 * - Workspace-symbol state machine: `ProviderRegistered` (the wildcard
 *   provider is registered on `WorkspaceSymbolProviderRegistry`) -> `Query`
 *   (workbench quick open's `getWorkspaceSymbols` calls
 *   `provideWorkspaceSymbols(query, token)`, which releases the previous
 *   result and invokes `language:provideWorkspaceSymbols` with
 *   `{ query, requestId }`) -> `Reply` (Mountain forwards to Cocoon's
 *   `$provideWorkspaceSymbols`, annotates `_providerHandle`, and Sky revives
 *   URIs and stamps the handle on each symbol before returning them to quick
 *   open; `language:resolveWorkspaceSymbol` and
 *   `language:releaseWorkspaceSymbols` complete the two-phase lifecycle).
 * - `MUST` send a unique `requestId` and call `language:cancelRequest` when
 *   the provider token is cancelled; the Mountain handler binds that id around
 *   the provider forward.
 * - `MUST` implement the two-phase resolve/release callbacks for completion
 *   items, code actions, code lenses, inlay hints, document links, workspace
 *   symbols, paste edits and drop edits: each `resolve*` forwards
 *   `language:resolve*` with the `_providerHandle` Mountain annotated on the
 *   provide reply and the extHost cache id (`_id`, `cacheId` or `_cacheId`),
 *   merges the resolved fields into the original item and returns the item
 *   unchanged when the handle/id is missing or the invoke fails; each list
 *   `dispose` releases the cache id through `language:release*`. Workspace
 *   symbol search releases the previous result before issuing the next.
 * - `MUST` revive `$mid` URI components in results (definitions, references,
 *   code-action edits, links, rename edits, workspace symbols) through
 *   `__CEL_SERVICES__.URI.revive`/`URI.from`.
 * - `MUST` inflate the extension-host compressed suggest DTO
 *   (`{ a, b, c, ... }` letter keys) for completions and convert color arrays
 *   to `{ red, green, blue, alpha }` objects.
 * - `MUST` preserve extHost's hover shape (including
 *   `canIncreaseVerbosity`/`canDecreaseVerbosity`) and return formatting
 *   results as extHost `{ range, text }` edits.
 * - `MUST` forward the hover `HoverContext` (`includeDeclaration`, `verbosity`)
 *   and the code-action context (`diagnostics`, `only`, `trigger`) to
 *   Mountain so quick fixes can match the triggering markers.
 * - `MUST` send zero-based `{ line, character }` positions and flat one-based
 *   Monaco ranges for the language channels; drop/paste data transfers are
 *   serialized as extHost `{ items: [[mime, item]] }` DTOs and their replies
 *   converted back to the workbench provider shapes.
 * - `MUST NOT` throw when `__CEL_SERVICES__`, a registry or the provider
 *   bridge is missing (mechanism: `try`/`catch` and optional chaining).
 *
 * ## Limits
 *
 * - Native extension-host RPC registers no Sky language provider at all; the
 *   stock workbench providers serve every extension registration and refresh
 *   event. Non-native shells retain the legacy wildcard provider path below.
 * - Workspace-symbol and call/type hierarchy registration is dormant unless
 *   the workbench exposes `__CEL_SERVICES__.WorkspaceSymbolProviderRegistry` /
 *   `CallHierarchyProviderRegistry` / `TypeHierarchyProviderRegistry` (or the
 *   `callHierarchyProvider` / `typeHierarchyProvider` aliases /
 *   `LanguageFeatures` fields): the compiled workbench's
 *   `ILanguageFeaturesService` has no such fields, so `CELExposeAccessor`
 *   publishes the module registries on the services bag.
 * - `ILanguageFeaturesService` has no separate multi-range formatting
 *   registry: `provideDocumentRangesFormattingEdits` is added to the
 *   `documentRangeFormattingEditProvider` provider, matching the workbench's
 *   `RangeFormattingAdapter`. Extensions whose range provider lacks that
 *   method fail the ext-host assertion and Mountain answers `null`; the
 *   provider then falls back to `language:provideDocumentRangeFormattingEdits`
 *   once per range so range formatting still works.
 * - Drop/paste edit metadata (`dropMimeTypes`, `pasteMimeTypes`,
 *   `providedDropEditKinds`, `providedPasteEditKinds`) starts permissive
 *   (`*` / `*` mime types, empty kind lists) and is refreshed from Mountain's
 *   `language:getRegistrationMetadata` IPC channel as extensions register.
 *   `resolveDocumentDropEdit`/`resolveDocumentPasteEdit`,
 *   cache release and the `$resolveDocumentOnDropFileData`/
 *   `$resolvePasteFileData` file-data resolvers are wired; the resolver
 *   returns the bytes embedded in `fileData.data` while the provide request
 *   is in flight.
 * - Paste/drop `additionalEdit` replies are passed through after reviving
 *   `$mid` URIs; nested workspace-edit entries rely on the workbench's bulk
 *   edit DTO shape. `text/uri-list` items carry `uriListData` as plain URI
 *   strings.
 * - Semantic-token `getLegend()` starts from the canonical legend and is
 *   replaced from each reply's `_legend`: Mountain now builds one process-wide
 *   legend extended with every provider's custom token types and modifiers
 *   (canonical names first, provider handle order), so custom token data
 *   round-trips through Monaco instead of collapsing to `variable`/being
 *   dropped and metadata refreshes stay index-compatible. Modifier bitmasks
 *   remain 64-bit.
 *   Completion, signature-help and on-type trigger
 *   characters start with conservative defaults and are refreshed from
 *   `language:getRegistrationMetadata`; a provider registered after the last
 *   refresh is picked up on the next refresh triggered by a provide call
 *   (throttled to once per second) or on the next bridge install.
 * - Completion, code-action, code-lens, inlay-hint, link, signature-help,
 *   paste/drop edit, semantic-token and hierarchy sessions release their
 *   extHost cache/session ids. Hover has no release hook: Monaco's hover
 *   provider has no per-hover dispose and the upstream main-thread hover
 *   registration never calls `$releaseHover` (its `FinalizationRegistry` hook
 *   is commented out), so `language:releaseHover` stays unused by Sky. Resolve
 *   is best-effort: a failed invoke leaves the original item untouched.
 * - File data is only embedded when the workbench `asFile()` item exposes
 *   `data()`; a file whose data cannot be read (or an absent `File.data`)
 *   omits `fileData.data` and makes the extHost resolver fail explicitly.
 */

import { GlobalProviderRegistrationBroker } from "@codeeditorland/common/Generated/ProviderRegistration/ProviderRegistration.js";

import {
	Sleep,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";

import { RecordEffect } from "@codeeditorland/common/Target/Function/EffectLedger.js";

import EncodeBytesBase64 from "@codeeditorland/common/Target/Function/EncodeBytesBase64.js";

import { MintRequestID } from "@codeeditorland/common/Target/Function/Identity.js";

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import {
	SkyLanguageFeaturesAdapter,
	type SkyLanguageFeatureRegistryKey,
} from "../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";

import { OnServicesReady } from "./ServiceReadiness.js";

/**
 * Canonical semantic-token types shared with Mountain's
 * `LanguageFeatureProvider::Metadata::CanonicalTokenTypes`.
 */
const CanonicalTokenTypes = [
	"namespace",

	"type",

	"class",

	"enum",

	"interface",

	"struct",

	"typeParameter",

	"parameter",

	"variable",

	"property",

	"enumMember",

	"decorator",

	"event",

	"function",

	"method",

	"macro",

	"label",

	"comment",

	"string",

	"keyword",

	"number",

	"regexp",

	"operator",

	"member",
];

/**
 * Canonical semantic-token modifiers shared with Mountain's
 * `LanguageFeatureProvider::Metadata::CanonicalTokenModifiers`.
 */
const CanonicalTokenModifiers = [
	"declaration",

	"definition",

	"readonly",

	"static",

	"deprecated",

	"abstract",

	"async",

	"modification",

	"documentation",

	"defaultLibrary",
];

/** The legend returned by both wildcard semantic-token providers. */
const SemanticTokenLegend = {
	tokenModifiers: [...CanonicalTokenModifiers],

	tokenTypes: [...CanonicalTokenTypes],
};

/** Phase of one semantic-token cache entry. */
type SemanticTokenPhase = "TokensRequested" | "Provided" | "Cached";

/** One cached semantic-token result for a document (full) or range. */
interface SemanticTokenState {
	/** Current phase of the request/cache state machine. */
	phase: SemanticTokenPhase;

	/** ExtHost adapter result id (numeric string) of the last result. */
	rawResultId: string;

	/** Result id returned to Monaco (handle-scoped for full tokens). */
	resultId: string;

	/** Previous result id carried by the in-flight request, when any. */
	previousResultId: string | null;

	/** Provider handle that produced the cached result. */
	handle?: number;

	/** Normalized token data/edits retained for the cache. */
	tokens?: any;
}

/** Register the non-native fallback wildcard providers; native RPC yields to stock. */
export default async (Dependencies: {
	GetServices: () => Record<string, unknown> | null;

	Invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

	RegisterCleanup?: (Cleanup: () => void) => void;
}): Promise<void> => {
	const { GetServices, Invoke, RegisterCleanup } = Dependencies;

	/** Stock `MainThreadLanguageFeatures` owns every provider under native RPC. */
	const NativeExtensionHostOwnsLanguageFeatures =
		SkyLanguageFeaturesAdapter.NativeExtensionHostOwns();

	if (NativeExtensionHostOwnsLanguageFeatures) return;

	const Selector = { exclusive: false, language: "*" };

	/**
	 * The disposables returned by every registry `register` call. They are
	 * retained for the lifetime of the page so the workbench's GC-based
	 * disposable tracker sees each registration as owned, and are disposed on
	 * the bridge's teardown (or `pagehide` when no cleanup hook was supplied).
	 */
	const Registrations: Array<{ dispose?: () => void }> = [];

	/** Dispose every retained registration once. */
	const DisposeRegistrations = (): void => {
		for (const Registration of Registrations.splice(0)) {
			try {
				Registration?.dispose?.();
			} catch {
				/* the registry may already be torn down */
			}
		}
	};

	/** A unique request id for `language:cancelRequest`. */
	const NextRequestID = (): string => `sky-language-${MintRequestID()}`;

	/** Invoke one language-feature channel with cancellation wiring. */
	const InvokeFeature = async (
		Method: string,

		Payload: Record<string, unknown>,

		Token: unknown,
	): Promise<any> => {
		const TokenAny = Token as any;

		if (TokenAny?.isCancellationRequested) return null;

		RefreshMetadataThrottled();

		const RequestID = NextRequestID();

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

			const Response = await Invoke("MountainIPCInvoke", {
				method: Method,
				params: [{ ...Payload, requestId: RequestID }],
			});

			if (TokenAny?.isCancellationRequested) return null;

			return Response ?? null;
		} catch {
			return null;
		} finally {
			try {
				Subscription?.dispose?.();
			} catch {
				/* listener may already be disposed */
			}
		}
	};

	/** Reads the provider handle Mountain annotated on a reply or item. */
	const ProviderHandleOf = SkyLanguageFeaturesAdapter.DecodeProviderHandle;

	/** Copies defined fields from `Source` onto `Target` (VS Code `mixin`). */
	const MergeDefined = (Target: any, Source: any): any => {
		const Output = { ...Target };

		if (Source !== null && typeof Source === "object") {
			for (const Key of Object.keys(Source)) {
				if (Source[Key] !== undefined) Output[Key] = Source[Key];
			}
		}

		return Output;
	};

	/** Stamps `_providerHandle` onto an item, keeping an existing value. */
	const WithHandle = (Item: any, Handle: number | undefined): any => {
		if (
			Handle === undefined ||
			Item === null ||
			typeof Item !== "object" ||
			Array.isArray(Item)
		) {
			return Item;
		}

		return { ...Item, _providerHandle: ProviderHandleOf(Item) ?? Handle };
	};

	/** Fire-and-forget Mountain IPC call for release/lifecycle notifications. */
	const InvokeNotification = (
		Method: string,

		Payload: Record<string, unknown>,
	): void => {
		void Invoke("MountainIPCInvoke", {
			method: Method,
			params: [Payload],
		}).catch(() => {});
	};

	/** Releases a provider cache id through a Mountain release channel. */
	const ReleaseItem = (
		Method: string,

		Handle: number | undefined,

		ID: unknown,
	): void => {
		if (Handle === undefined || ID === undefined || ID === null) return;

		InvokeNotification(Method, { handle: Handle, id: ID });
	};

	/** Invokes a Mountain resolve channel with the provider handle and id. */
	const ResolveItem = async (
		Method: string,

		Handle: number | undefined,

		Field: string,

		ID: unknown,

		Token: any,
	): Promise<any> => {
		if (Handle === undefined || ID === undefined || ID === null)
			return null;

		return InvokeFeature(Method, { handle: Handle, [Field]: ID }, Token);
	};

	/** The model's URI string, or `""` when absent. */
	const ModelURI = (Model: any): string => {
		const URI = Model?.uri;

		if (!URI) return "";

		try {
			if (typeof URI.toString === "function") return URI.toString();
		} catch {
			/* fall through to String */
		}

		return String(URI);
	};

	/** Convert Monaco's one-based position to the zero-based wire position. */
	const Position0 = (Position: any): { line: number; character: number } => ({
		character: Math.max(0, (Position?.column ?? 1) - 1),

		line: Math.max(0, (Position?.lineNumber ?? 1) - 1),
	});

	/** Copy a Monaco range into a plain IRange object. */
	const RangeOf = (Range: any): Record<string, number> | null => {
		if (!Range) return null;

		return {
			endColumn: Range.endColumn ?? 1,

			endLineNumber: Range.endLineNumber ?? 1,

			startColumn: Range.startColumn ?? 1,

			startLineNumber: Range.startLineNumber ?? 1,
		};
	};

	/** Preserve a selection shape, or normalize a plain range. */
	const RangeOrSelectionOf = (Value: any): Record<string, number> | null => {
		if (!Value) return null;

		if (typeof Value.selectionStartLineNumber === "number") {
			return {
				positionColumn: Value.positionColumn ?? 1,

				positionLineNumber: Value.positionLineNumber ?? 1,

				selectionStartColumn: Value.selectionStartColumn ?? 1,

				selectionStartLineNumber: Value.selectionStartLineNumber,
			};
		}

		return RangeOf(Value);
	};

	/** Copy the formatting options the extension host understands. */
	const OptionsOf = (Options: any): Record<string, unknown> => {
		const Result: Record<string, unknown> = {
			insertSpaces:
				typeof Options?.insertSpaces === "boolean"
					? Options.insertSpaces
					: true,

			tabSize: typeof Options?.tabSize === "number" ? Options.tabSize : 4,
		};

		for (const Key of [
			"insertFinalNewline",

			"trimFinalNewlines",

			"trimTrailingWhitespace",
		]) {
			if (typeof Options?.[Key] === "boolean") Result[Key] = Options[Key];
		}

		return Result;
	};

	/** Revive `$mid` URI components anywhere in a result tree. */
	const ReviveUris = (Value: any): any => {
		const URI = (GetServices() as any)?.URI;

		const ReviveOne = (Candidate: any): any => {
			try {
				if (typeof URI?.revive === "function")
					return URI.revive(Candidate);

				if (typeof URI?.from === "function") return URI.from(Candidate);

				if (
					typeof URI?.parse === "function" &&
					typeof Candidate?.external === "string"
				) {
					return URI.parse(Candidate.external);
				}
			} catch {
				/* keep the raw value when revival fails */
			}

			return Candidate;
		};

		const LooksLikeURI = (Candidate: any): boolean =>
			Candidate !== null &&
			typeof Candidate === "object" &&
			!Array.isArray(Candidate) &&
			(Candidate.$mid === 1 ||
				(typeof Candidate.scheme === "string" &&
					typeof Candidate.path === "string"));

		const URIKeys = new Set([
			"documentUri",

			"modifiedUri",

			"originalUri",

			"resource",

			"target",

			"targetUri",

			"uri",
		]);

		const Walk = (Input: any, Field?: string): any => {
			if (Array.isArray(Input)) return Input.map((Each) => Walk(Each));

			if (
				typeof Input === "string" &&
				Field !== undefined &&
				URIKeys.has(Field) &&
				typeof URI?.parse === "function"
			) {
				try {
					return URI.parse(Input);
				} catch {
					return Input;
				}
			}

			if (Input !== null && typeof Input === "object") {
				if (LooksLikeURI(Input)) return ReviveOne(Input);

				const Output: Record<string, unknown> = {};

				for (const Key of Object.keys(Input)) {
					Output[Key] = Walk(Input[Key], Key);
				}

				return Output;
			}

			return Input;
		};

		return Walk(Value);
	};

	/** Convert the extension-host color array or object to Monaco's shape. */
	const NormalizeColor = (
		Color: any,
	): { alpha: number; blue: number; green: number; red: number } => {
		if (Array.isArray(Color)) {
			return {
				alpha: Number(Color[3] ?? 1),

				blue: Number(Color[2] ?? 0),

				green: Number(Color[1] ?? 0),

				red: Number(Color[0] ?? 0),
			};
		}

		if (Color !== null && typeof Color === "object") {
			return {
				alpha: Number(Color.alpha ?? 1),

				blue: Number(Color.blue ?? 0),

				green: Number(Color.green ?? 0),

				red: Number(Color.red ?? 0),
			};
		}

		return { alpha: 1, blue: 0, green: 0, red: 0 };
	};

	/** Inflate one compressed `ISuggestDataDto` entry or pass a DTO item through. */
	const InflateCompletionItem = (
		Item: any,

		DefaultRange: any,

		ProviderHandle?: number,
	): any => {
		if (Item === null || typeof Item !== "object") return null;

		const Compressed =
			!("label" in Item) && ("a" in Item || "b" in Item || "h" in Item);

		const Handle = ProviderHandleOf(Item) ?? ProviderHandle;

		if (Compressed) {
			const Label = Item.a;

			const Command = Item.o
				? {
						arguments: Item.n ? [Item.n] : Item.p,

						id: Item.o,

						title: "",
					}
				: undefined;

			return {
				_id: Item.x ?? Item._id,

				_providerHandle: Handle,

				additionalTextEdits: Item.l,

				command: Command,

				commitCharacters:
					typeof Item.k === "string" ? Array.from(Item.k) : Item.k,

				detail: Item.c,

				documentation: Item.d,

				filterText: Item.f,

				insertText:
					Item.h ??
					(typeof Label === "string" ? Label : Label?.label),

				insertTextRules: Item.i,

				kind: Item.b,

				label: Label,

				preselect: Item.g,

				range: Item.j ?? DefaultRange,

				sortText: Item.e,

				tags: Item.m,
			};
		}

		const Output = { ...Item };

		if (
			Output.insertText === undefined &&
			typeof Output.label === "string"
		) {
			Output.insertText = Output.label;
		}

		if (Output._id === undefined) Output._id = Item.x ?? Item._id;

		if (Output._providerHandle === undefined) {
			Output._providerHandle = Handle;
		}

		return Output;
	};

	/** Normalize a completion reply into a Monaco `CompletionList`. */
	const NormalizeCompletions = (Response: any): any => {
		if (!Response) return { incomplete: false, suggestions: [] };

		if (Array.isArray(Response)) {
			return {
				incomplete: false,

				suggestions: Response.map((Item: any) =>
					InflateCompletionItem(Item, undefined),
				).filter(Boolean),
			};
		}

		const ProviderHandle = ProviderHandleOf(Response);

		const RawItems = Array.isArray(Response.suggestions)
			? Response.suggestions
			: Array.isArray(Response.b)
				? Response.b
				: Array.isArray(Response.items)
					? Response.items
					: [];

		const DefaultRange =
			Response.a ?? Response.defaultRanges ?? Response.range;

		const Incomplete =
			Response.incomplete === true ||
			Response.isIncomplete === true ||
			Response.c === true;

		return {
			dispose:
				ProviderHandle !== undefined && typeof Response.x === "number"
					? () =>
							ReleaseItem(
								"language:releaseCompletionItems",

								ProviderHandle,

								Response.x,
							)
					: undefined,

			incomplete: Incomplete,

			suggestions: RawItems.map((Item: any) =>
				InflateCompletionItem(Item, DefaultRange, ProviderHandle),
			).filter(Boolean),
		};
	};

	/** Convert a numeric array or typed array into `Uint32Array`. */
	const Uint32ArrayFrom = (Data: any): Uint32Array => {
		if (Data instanceof Uint32Array) return Data;

		if (Array.isArray(Data)) {
			return Uint32Array.from(Data, (Value: any) => Number(Value) >>> 0);
		}

		if (
			Data !== null &&
			typeof Data === "object" &&
			typeof Data.length === "number"
		) {
			return Uint32Array.from(
				Data as ArrayLike<number>,

				(Value: any) => Number(Value) >>> 0,
			);
		}

		return new Uint32Array(0);
	};

	/** Normalize full/delta semantic-token replies into Monaco results. */
	const NormalizeSemanticTokens = (Response: any): any => {
		if (!Response) return null;

		const ResponseLegend = Response._legend;

		if (
			ResponseLegend &&
			typeof ResponseLegend === "object" &&
			Array.isArray(ResponseLegend.tokenTypes) &&
			Array.isArray(ResponseLegend.tokenModifiers)
		) {
			SemanticTokenLegend.tokenTypes =
				ResponseLegend.tokenTypes.map(String);

			SemanticTokenLegend.tokenModifiers =
				ResponseLegend.tokenModifiers.map(String);
		}

		if (Response.type === "delta" && Array.isArray(Response.deltas)) {
			return {
				edits: Response.deltas.map((Delta: any) => ({
					data: Delta.data ? Uint32ArrayFrom(Delta.data) : undefined,

					deleteCount: Number(Delta.deleteCount ?? 0),

					start: Number(Delta.start ?? 0),
				})),

				resultId:
					Response.id !== undefined
						? String(Response.id)
						: Response.resultId,
			};
		}

		const Data = Response.data ?? Response.resultData;

		if (Data === undefined) return null;

		return {
			data: Uint32ArrayFrom(Data),

			resultId:
				Response.id !== undefined
					? String(Response.id)
					: Response.resultId,
		};
	};

	/** Read an array result, accepting a wrapper object with one array key. */
	const ArrayOf = (Response: any, Key?: string): any[] => {
		if (Array.isArray(Response)) return Response;

		if (Key && Array.isArray(Response?.[Key])) return Response[Key];

		return [];
	};

	/** Semantic-token `resultId -> provider handle` for release callbacks. */
	const SemanticTokenHandles = new Map<string, number>();

	/**
	 * Semantic-token state by `full|<uri>` (document) and
	 * `range|<uri>|<start>:<end>` (document range).
	 */
	const SemanticTokenStates = new Map<string, SemanticTokenState>();

	/** The full-document semantic-token cache key. */
	const SemanticTokenFullKey = (URI: string): string => `full|${URI}`;

	/** The zero-based start/end positions forwarded for range tokens. */
	const SemanticTokenRangePositions = (
		Range: any,
	): {
		end: { line: number; character: number };

		start: { line: number; character: number };
	} => {
		const Start = Range?.getStartPosition?.() ?? Range?.start ?? null;

		const End = Range?.getEndPosition?.() ?? Range?.end ?? null;

		const StartLine = Start?.lineNumber ?? Range?.startLineNumber ?? 1;

		const StartColumn = Start?.column ?? Range?.startColumn ?? 1;

		const EndLine = End?.lineNumber ?? Range?.endLineNumber ?? 1;

		return {
			end: {
				character: Math.max(
					0,

					(End?.column ?? Range?.endColumn ?? 1) - 1,
				),

				line: Math.max(0, EndLine - 1),
			},

			start: {
				character: Math.max(0, StartColumn - 1),

				line: Math.max(0, StartLine - 1),
			},
		};
	};

	/** The range semantic-token cache key for a document range. */
	const SemanticTokenRangeKey = (URI: string, Range: any): string => {
		const Positions = SemanticTokenRangePositions(Range);

		return (
			`range|${URI}|${Positions.start.line}:${Positions.start.character}` +
			`:${Positions.end.line}:${Positions.end.character}`
		);
	};

	/** Reads a non-negative integer result id as a string, else `null`. */
	const SemanticResultIDOf = (Value: any): string | null => {
		if (
			typeof Value === "number" &&
			Number.isInteger(Value) &&
			Value >= 0
		) {
			return String(Value);
		}

		if (typeof Value === "string" && /^\d+$/.test(Value)) return Value;

		return null;
	};

	/**
	 * Resolves the previous result id to forward for `Key`: only the last
	 * result id returned to Monaco for that document/range is accepted.
	 */
	const PreviousSemanticResultOf = (
		Key: string,

		LastResultID: any,
	): { handle?: number; raw: string | null } => {
		const State = SemanticTokenStates.get(Key);

		if (
			!State ||
			State.resultId === "" ||
			State.rawResultId === "" ||
			LastResultID === undefined ||
			LastResultID === null
		) {
			return { raw: null };
		}

		const Last = String(LastResultID);

		if (Last !== State.resultId && Last !== State.rawResultId) {
			return { raw: null };
		}

		const Raw = SemanticResultIDOf(State.rawResultId);

		return Raw === null
			? { raw: null }
			: { handle: State.handle, raw: Raw };
	};

	/** Starts `TokensRequested(previousResultId)`, keeping the last cache. */
	const RequestSemanticTokens = (
		Key: string,

		PreviousResultID: string | null,

		Handle?: number,
	): void => {
		const Previous = SemanticTokenStates.get(Key);

		SemanticTokenStates.set(Key, {
			handle: Handle ?? Previous?.handle,

			phase: "TokensRequested",

			previousResultId: PreviousResultID,

			rawResultId: Previous?.rawResultId ?? "",

			resultId: Previous?.resultId ?? "",

			tokens: Previous?.tokens,
		});
	};

	/** Records `Provided(resultId/tokens)` and moves the entry to `Cached`. */
	const CacheSemanticTokens = (
		Key: string,

		RawResultID: string | null,

		ResultID: string | null,

		Handle: number | undefined,

		Tokens: any,

		PreviousResultID: string | null,
	): void => {
		const State: SemanticTokenState = {
			handle: Handle,

			phase: "Provided",

			previousResultId: PreviousResultID,

			rawResultId: RawResultID ?? "",

			resultId: ResultID ?? "",

			tokens: Tokens,
		};

		SemanticTokenStates.set(Key, State);

		if (RawResultID !== null && ResultID !== null) State.phase = "Cached";
	};

	/** Convert a Monaco color object or array to the ext-host RGBA tuple. */
	const ColorTupleOf = (Color: any): number[] => {
		const Normalized = NormalizeColor(Color);

		return [
			Normalized.red,

			Normalized.green,

			Normalized.blue,

			Normalized.alpha,
		];
	};

	/** Read the string value of a string or `{ value }` edit kind. */
	const KindValueOf = (Value: any): string => {
		if (typeof Value === "string") return Value;

		if (typeof Value?.value === "string") return Value.value;

		return "";
	};

	/** A minimal `HierarchicalKind`-shaped value for paste/drop edit kinds. */
	const KindOf = (Value: any): any => {
		const Raw = KindValueOf(Value);

		return {
			append: (...Parts: string[]) =>
				KindOf(Raw ? [Raw, ...Parts].join(".") : Parts.join(".")),

			contains: (Other: any) => {
				const OtherValue = KindValueOf(Other);

				return (
					Raw === "" ||
					OtherValue === Raw ||
					OtherValue.startsWith(`${Raw}.`)
				);
			},

			equals: (Other: any) => KindValueOf(Other) === Raw,

			intersects: (Other: any) => {
				const OtherValue = KindValueOf(Other);

				return (
					Raw === "" ||
					OtherValue === Raw ||
					OtherValue.startsWith(`${Raw}.`) ||
					Raw.startsWith(`${OtherValue}.`)
				);
			},

			value: Raw,
		};
	};

	/** Base64-encode a workbench `File.data()` result for the IPC DTO. */
	const Base64Of = (Data: any): string | undefined => {
		if (!Data) return undefined;

		let Bytes: Uint8Array | undefined;

		try {
			if (Data instanceof Uint8Array) {
				Bytes = Data;
			} else if (ArrayBuffer.isView(Data)) {
				Bytes = new Uint8Array(
					Data.buffer,

					Data.byteOffset,

					Data.byteLength,
				);
			} else if (Data instanceof ArrayBuffer) {
				Bytes = new Uint8Array(Data);
			} else if (
				typeof Data !== "string" &&
				typeof Data?.length === "number"
			) {
				Bytes = Uint8Array.from(
					Data as ArrayLike<number>,

					(Each: any) => Number(Each) & 0xff,
				);
			}
		} catch {
			Bytes = undefined;
		}

		if (!Bytes) return undefined;

		try {
			return EncodeBytesBase64(Bytes);
		} catch {
			return undefined;
		}
	};

	/** Convert the workbench's `VSDataTransfer` into the ext-host DTO. */
	const DataTransferDTOFrom = async (
		Transfer: any,
	): Promise<{ items: Array<[string, Record<string, unknown>]> }> => {
		const Items: Array<[string, Record<string, unknown>]> = [];

		if (!Transfer || typeof Transfer[Symbol.iterator] !== "function") {
			return { items: Items };
		}

		try {
			for (const Entry of Transfer) {
				if (!Array.isArray(Entry) || Entry.length < 2) continue;

				const Type = String(Entry[0] ?? "");

				const Item = (Entry[1] ?? {}) as any;

				let AsString = "";

				try {
					AsString =
						typeof Item.asString === "function"
							? String(await Item.asString())
							: String(Item.value ?? "");
				} catch {
					AsString = "";
				}

				let FileData: unknown;

				try {
					const File =
						typeof Item.asFile === "function"
							? Item.asFile()
							: undefined;

					if (File) {
						let Data: string | undefined;

						try {
							Data =
								typeof File.data === "function"
									? Base64Of(await File.data())
									: undefined;
						} catch {
							/* file bytes unavailable - resolver fails explicitly */
							Data = undefined;
						}

						FileData = {
							data: Data,

							id: String(File.id ?? Item.id ?? ""),

							name: String(File.name ?? ""),

							uri: File.uri,
						};
					}
				} catch {
					/* a throwing asFile() degrades to a plain string item */
				}

				const DTO: Record<string, unknown> = {
					asString: AsString,

					fileData: FileData,

					id: String(Item.id ?? `${Type}-${Items.length}`),
				};

				if (Type.toLowerCase() === "text/uri-list") {
					DTO["uriListData"] = AsString.split(/\r?\n/).filter(
						(Line: string) =>
							Line.length > 0 && !Line.startsWith("#"),
					);
				}

				Items.push([Type, DTO]);
			}
		} catch {
			/* malformed transfer - return what was collected */
		}

		return { items: Items };
	};

	/** Build the minimal `VSDataTransfer`-shaped value from a prepare reply. */
	const DataTransferFromDTO = (DTO: any): any => {
		const Entries: Array<[string, any]> = [];

		const Items: unknown[] = Array.isArray(DTO?.items) ? DTO.items : [];

		for (const Entry of Items) {
			if (!Array.isArray(Entry) || Entry.length < 2) continue;

			const Type = String(Entry[0] ?? "");

			const Item = (Entry[1] ?? {}) as any;

			const AsString = String(Item.asString ?? "");

			Entries.push([
				Type,

				{
					asFile: () => undefined,

					asString: async () => AsString,

					id: Item.id,

					value: AsString,
				},
			]);
		}

		const Lower = new Map<string, any>(
			Entries.map(([Type, Item]): [string, any] => [
				Type.toLowerCase(),

				Item,
			]),
		);

		return {
			get: (MIME: string) => Lower.get(String(MIME).toLowerCase()),

			has: (MIME: string) => Lower.has(String(MIME).toLowerCase()),

			matches: (Pattern: string) =>
				Lower.has(String(Pattern).toLowerCase()),

			get size() {
				return Entries.length;
			},

			[Symbol.iterator]: () => Entries[Symbol.iterator](),
		};
	};

	/** Stable key for a workbench URI in the multi-document highlight map. */
	const URIKeyOf = (URI: any): string => {
		if (URI === null || URI === undefined) return "";

		try {
			if (
				typeof URI.toString === "function" &&
				URI.toString !== Object.prototype.toString
			) {
				return URI.toString();
			}
		} catch {
			/* fall through to component serialization */
		}

		if (typeof URI.external === "string") return URI.external;

		if (typeof URI.scheme === "string" && typeof URI.path === "string") {
			const Authority =
				typeof URI.authority === "string" ? URI.authority : "";

			let Text = `${URI.scheme}://${Authority}${URI.path}`;

			if (typeof URI.query === "string" && URI.query.length > 0) {
				Text += `?${URI.query}`;
			}

			if (typeof URI.fragment === "string" && URI.fragment.length > 0) {
				Text += `#${URI.fragment}`;
			}

			return Text;
		}

		return String(URI);
	};

	/** Build the `ResourceMap`-shaped reply the word highlighter iterates. */
	const MultiDocumentHighlightMapOf = (Response: any): any => {
		const Store = new Map<string, any[]>();

		for (const Entry of ArrayOf(Response)) {
			const Key = URIKeyOf(Entry?.uri);

			const Highlights = Array.isArray(Entry?.highlights)
				? Entry.highlights
				: [];

			if (Store.has(Key)) {
				Store.get(Key)!.push(...Highlights);
			} else {
				Store.set(Key, [...Highlights]);
			}
		}

		return {
			clear: () => Store.clear(),

			delete: (URI: any) => Store.delete(URIKeyOf(URI)),

			entries: () => Store.entries(),

			forEach: (Callback: (Value: any, Key: any) => void) => {
				for (const [Key, Value] of Store) {
					Callback(Value, Key);
				}
			},

			get: (URI: any) => Store.get(URIKeyOf(URI)),

			has: (URI: any) => Store.has(URIKeyOf(URI)),

			keys: () => Store.keys(),

			set: (URI: any, Highlights: any) => {
				Store.set(URIKeyOf(URI), Highlights);

				return undefined;
			},

			get size() {
				return Store.size;
			},

			values: () => Store.values(),

			[Symbol.iterator]: () => Store.entries(),
		};
	};

	/** Normalize ext-host drop/paste edit DTOs for the workbench. */
	const DropOrPasteEditsOf = (
		Response: any,

		DefaultKind: boolean,
	): any[] =>
		ArrayOf(Response).map((Edit: any) => {
			const Kind =
				Edit?.kind === undefined || Edit?.kind === null
					? DefaultKind
						? KindOf("")
						: undefined
					: KindOf(Edit.kind);

			const YieldTo = Array.isArray(Edit?.yieldTo)
				? Edit.yieldTo.map((Each: any) => ({
						kind: KindOf(Each),
					}))
				: undefined;

			const AdditionalEdit =
				Edit?.additionalEdit !== undefined &&
				Edit?.additionalEdit !== null
					? ReviveUris(Edit.additionalEdit)
					: undefined;

			return {
				...Edit,

				additionalEdit: AdditionalEdit,

				kind: Kind,

				yieldTo: YieldTo,
			};
		});

	/** Inline wildcard provider implementations keyed by registry name. */
	const ProviderImplementations: Array<[SkyLanguageFeatureRegistryKey, any]> = [
		[
			"hoverProvider",

			{
				provideHover: async (
					Model: any,

					Position: any,

					Token: any,

					Context: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return null;

					const Response = await InvokeFeature(
						"language:provideHover",

						{
							context:
								Context && typeof Context === "object"
									? Context
									: {},
							position: Position0(Position),
							uri: URI,
						},

						Token,
					);

					if (!Response) return null;

					const Contents = ArrayOf(Response, "contents");

					if (Contents.length === 0) return null;

					// Preserve extHost's optional verbosity fields alongside
					// the contents and range.
					return { ...Response, contents: Contents };
				},
			},
		],

		[
			"completionProvider",

			{
				provideCompletionItems: async (
					Model: any,

					Position: any,

					Context: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return { incomplete: false, suggestions: [] };

					return NormalizeCompletions(
						await InvokeFeature(
							"language:provideCompletions",

							{
								context: {
									triggerCharacter: Context?.triggerCharacter,

									triggerKind: Context?.triggerKind ?? 0,
								},

								position: Position0(Position),

								token: null,

								uri: URI,
							},

							Token,
						),
					);
				},

				resolveCompletionItem: async (Item: any, Token: any) => {
					const Handle = ProviderHandleOf(Item);

					const ID = Item?._id ?? Item?.x;

					if (Handle === undefined || ID === undefined) return Item;

					const Response = await ResolveItem(
						"language:resolveCompletionItem",

						Handle,

						"id",

						ID,

						Token,
					);

					if (!Response) return Item;

					const Inflated = InflateCompletionItem(
						Response,

						Item.range,

						Handle,
					);

					if (!Inflated) return Item;

					return MergeDefined(Item, Inflated);
				},

				triggerCharacters: [".", "/", '"', "'", "@", "#", "<", ":"],
			},
		],

		[
			"definitionProvider",

			{
				provideDefinition: async (
					Model: any,

					Position: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return null;

					return (
						ReviveUris(
							await InvokeFeature(
								"language:provideDefinition",

								{ position: Position0(Position), uri: URI },

								Token,
							),
						) ?? null
					);
				},
			},
		],

		[
			"typeDefinitionProvider",

			{
				provideTypeDefinition: async (
					Model: any,

					Position: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return null;

					return (
						ReviveUris(
							await InvokeFeature(
								"language:provideTypeDefinition",

								{ position: Position0(Position), uri: URI },

								Token,
							),
						) ?? null
					);
				},
			},
		],

		[
			"declarationProvider",

			{
				provideDeclaration: async (
					Model: any,

					Position: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return null;

					return (
						ReviveUris(
							await InvokeFeature(
								"language:provideDeclaration",

								{ position: Position0(Position), uri: URI },

								Token,
							),
						) ?? null
					);
				},
			},
		],

		[
			"implementationProvider",

			{
				provideImplementation: async (
					Model: any,

					Position: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return null;

					return (
						ReviveUris(
							await InvokeFeature(
								"language:provideImplementation",

								{ position: Position0(Position), uri: URI },

								Token,
							),
						) ?? null
					);
				},
			},
		],

		[
			"referenceProvider",

			{
				provideReferences: async (
					Model: any,

					Position: any,

					Context: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return null;

					return (
						ReviveUris(
							await InvokeFeature(
								"language:provideReferences",

								{
									context: {
										includeDeclaration:
											Context?.includeDeclaration !==
											false,
									},

									position: Position0(Position),

									uri: URI,
								},

								Token,
							),
						) ?? null
					);
				},
			},
		],

		[
			"documentSymbolProvider",

			{
				provideDocumentSymbols: async (Model: any, Token: any) => {
					const URI = ModelURI(Model);

					if (!URI) return [];

					// Quick outline asks once and caches the empty result for the
					// model version. The first `language:provideDocumentSymbols`
					// call right after opening a file can return `null` while the
					// document delta reaches the extension host or while the
					// language extension is still registering its provider (the
					// attempt-14 probe needed 0.8-1.6 s before real symbols came
					// back). Retry with a short bounded backoff instead of
					// collapsing that transient null into an empty outline.
					const Language =
						typeof Model?.getLanguageId === "function"
							? String(Model.getLanguageId())
							: "";

					// A real language extension may still be activating (the
					// TypeScript extension takes several seconds on a cold or
					// loaded machine, and its memento hydration blocks on the
					// extension host event loop). Wait up to ~11.8 s for those
					// languages; plaintext/unknown models keep the short
					// ~3 s budget so an empty outline settles quickly.
					const Extended =
						Language.length > 0 && Language !== "plaintext";

					const RetryDelays = Extended
						? [0, 400, 600, 800, 1000, 1200, 1500, 1800, 2000, 2500]
						: [0, 200, 400, 600, 800, 1050];

					let Symbols: any[] = [];

					for (const Delay of RetryDelays) {
						if (Delay > 0) {
							await Sleep(SystemClock, Delay);
						}

						if (Token?.isCancellationRequested) return [];

						Symbols = ArrayOf(
							await InvokeFeature(
								"language:provideDocumentSymbols",

								{ uri: URI },

								Token,
							),

							"symbols",
						);

						if (Symbols.length > 0) return Symbols;
					}

					return Symbols;
				},
			},
		],

		[
			"codeActionProvider",

			{
				provideCodeActions: async (
					Model: any,

					RangeOrSelection: any,

					Context: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return undefined;

					const Only =
						typeof Context?.only === "string"
							? Context.only
							: Context?.only?.value;

					// Forward the workbench diagnostics that triggered the
					// request plus the `only` filter and trigger kind under the
					// vanilla `languages.CodeActionContext` keys (`trigger`,
					// not `triggerKind`).
					const Diagnostics = Array.isArray(Context?.diagnostics)
						? Context.diagnostics
						: [];

					const Response = await InvokeFeature(
						"language:provideCodeActions",

						{
							context: {
								diagnostics: Diagnostics,
								only: Only,
								trigger: Context?.trigger,
							},

							range: RangeOrSelectionOf(RangeOrSelection),

							uri: URI,
						},

						Token,
					);

					const Actions = ArrayOf(Response, "actions");

					if (!Response || Actions.length === 0) {
						return { actions: [], dispose: () => {} };
					}

					const ProviderHandle =
						ProviderHandleOf(Response) ??
						ProviderHandleOf(Actions[0]);

					return {
						actions: ReviveUris(
							Actions.map((Action: any) =>
								WithHandle(Action, ProviderHandle),
							),
						),

						dispose: () => {
							ReleaseItem(
								"language:releaseCodeActions",

								ProviderHandle,

								Response.cacheId,
							);
						},
					};
				},

				providedCodeActionKinds: [],

				resolveCodeAction: async (Action: any, Token: any) => {
					const Handle = ProviderHandleOf(Action);

					const ID = Action?.cacheId ?? Action?._cacheId;

					if (Handle === undefined || ID === undefined) return Action;

					const Response = await ResolveItem(
						"language:resolveCodeAction",

						Handle,

						"id",

						ID,

						Token,
					);

					if (!Response) return Action;

					return MergeDefined(Action, {
						command:
							Response.command !== undefined
								? Response.command
								: Action.command,

						edit:
							Response.edit !== undefined
								? ReviveUris(Response.edit)
								: Action.edit,
					});
				},
			},
		],

		[
			"codeLensProvider",

			{
				provideCodeLenses: async (Model: any, Token: any) => {
					const URI = ModelURI(Model);

					if (!URI) return undefined;

					const Response = await InvokeFeature(
						"language:provideCodeLenses",

						{ uri: URI },

						Token,
					);

					const Lenses = ArrayOf(Response, "lenses");

					if (!Response) return undefined;

					const ProviderHandle =
						ProviderHandleOf(Response) ??
						ProviderHandleOf(Lenses[0]);

					return {
						dispose: () => {
							ReleaseItem(
								"language:releaseCodeLenses",

								ProviderHandle,

								Response.cacheId,
							);
						},

						lenses: Lenses.map((Lens: any) =>
							WithHandle(Lens, ProviderHandle),
						),
					};
				},

				resolveCodeLens: async (
					_Model: any,

					CodeLens: any,

					Token: any,
				) => {
					const Handle = ProviderHandleOf(CodeLens);

					if (Handle === undefined) return CodeLens;

					const Response = await ResolveItem(
						"language:resolveCodeLens",

						Handle,

						"symbol",

						CodeLens,

						Token,
					);

					if (!Response) return CodeLens;

					return MergeDefined(CodeLens, Response);
				},
			},
		],

		[
			"documentFormattingEditProvider",

			{
				provideDocumentFormattingEdits: async (
					Model: any,

					Options: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return [];

					return ArrayOf(
						await InvokeFeature(
							"language:provideDocumentFormattingEdits",

							{ options: OptionsOf(Options), uri: URI },

							Token,
						),
					);
				},
			},
		],

		[
			"documentRangeFormattingEditProvider",

			{
				provideDocumentRangeFormattingEdits: async (
					Model: any,

					Range: any,

					Options: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return [];

					return ArrayOf(
						await InvokeFeature(
							"language:provideDocumentRangeFormattingEdits",

							{
								options: OptionsOf(Options),

								range: RangeOf(Range),

								uri: URI,
							},

							Token,
						),
					);
				},

				provideDocumentRangesFormattingEdits: async (
					Model: any,

					Ranges: any,

					Options: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return [];

					const OptionsPayload = OptionsOf(Options);

					const RangeList = (Ranges ?? []).map(RangeOf);

					const Response = await InvokeFeature(
						"language:provideDocumentRangesFormattingEdits",

						{
							options: OptionsPayload,

							ranges: RangeList,

							uri: URI,
						},

						Token,
					);

					if (Response !== null && Response !== undefined) {
						return ArrayOf(Response);
					}

					// Mountain answers null when the extension's range provider
					// has no `provideDocumentRangesFormattingEdits`; fall back
					// to the single-range channel so range formatting still
					// works for those extensions.
					const Edits: any[] = [];

					for (const Range of RangeList) {
						const Single = await InvokeFeature(
							"language:provideDocumentRangeFormattingEdits",

							{
								options: OptionsPayload,

								range: Range,

								uri: URI,
							},

							Token,
						);

						if ((Token as any)?.isCancellationRequested) {
							return [];
						}

						Edits.push(...ArrayOf(Single));
					}

					return Edits;
				},
			},
		],

		[
			"onTypeFormattingEditProvider",

			{
				autoFormatTriggerCharacters: [";", "\n", "}", ")", "]"],

				provideOnTypeFormattingEdits: async (
					Model: any,

					Position: any,

					Character: any,

					Options: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return [];

					return ArrayOf(
						await InvokeFeature(
							"language:provideOnTypeFormattingEdits",

							{
								character: Character,

								options: OptionsOf(Options),

								position: Position0(Position),

								uri: URI,
							},

							Token,
						),
					);
				},
			},
		],

		[
			"renameProvider",

			{
				provideRenameEdits: async (
					Model: any,

					Position: any,

					NewName: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return null;

					return (
						ReviveUris(
							await InvokeFeature(
								"language:provideRenameEdits",

								{
									newName: NewName,

									position: Position0(Position),

									uri: URI,
								},

								Token,
							),
						) ?? null
					);
				},

				resolveRenameLocation: async (
					Model: any,

					Position: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return null;

					return (
						(await InvokeFeature(
							"language:prepareRename",

							{ position: Position0(Position), uri: URI },

							Token,
						)) ?? null
					);
				},
			},
		],

		[
			"inlayHintsProvider",

			{
				provideInlayHints: async (
					Model: any,

					Range: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return undefined;

					const Response = await InvokeFeature(
						"language:provideInlayHints",

						{ range: RangeOf(Range), uri: URI },

						Token,
					);

					if (!Response) return undefined;

					const Hints = ArrayOf(Response, "hints");

					const ProviderHandle =
						ProviderHandleOf(Response) ??
						ProviderHandleOf(Hints[0]);

					return {
						dispose: () => {
							ReleaseItem(
								"language:releaseInlayHints",

								ProviderHandle,

								Response.cacheId,
							);
						},

						hints: ReviveUris(
							Hints.map((Hint: any) =>
								WithHandle(Hint, ProviderHandle),
							),
						),
					};
				},

				resolveInlayHint: async (Hint: any, Token: any) => {
					const Handle = ProviderHandleOf(Hint);

					const ID = Hint?.cacheId;

					if (Handle === undefined || ID === undefined) return Hint;

					const Response = await ResolveItem(
						"language:resolveInlayHint",

						Handle,

						"id",

						ID,

						Token,
					);

					if (!Response) return Hint;

					return MergeDefined(Hint, {
						label:
							Response.label !== undefined
								? ReviveUris(Response.label)
								: Hint.label,

						textEdits:
							Response.textEdits !== undefined
								? Response.textEdits
								: Hint.textEdits,

						tooltip:
							Response.tooltip !== undefined
								? Response.tooltip
								: Hint.tooltip,
					});
				},
			},
		],

		[
			"foldingRangeProvider",

			{
				provideFoldingRanges: async (
					Model: any,

					_Context: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return [];

					return ArrayOf(
						await InvokeFeature(
							"language:provideFoldingRanges",

							{ uri: URI },

							Token,
						),
					);
				},
			},
		],

		[
			"documentSemanticTokensProvider",

			{
				getLegend: () => SemanticTokenLegend,

				provideDocumentSemanticTokens: async (
					Model: any,

					LastResultID: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return null;

					const Key = SemanticTokenFullKey(URI);

					// The previous result id is only valid when it equals the
					// last result id returned to Monaco for this document.
					const Previous = PreviousSemanticResultOf(
						Key,

						LastResultID,
					);

					RequestSemanticTokens(
						Key,

						Previous.raw,

						Previous.handle,
					);

					const Response = await InvokeFeature(
						"language:provideSemanticTokens",

						Previous.raw !== null
							? { previousResultId: Previous.raw, uri: URI }
							: { uri: URI },

						Token,
					);

					const Normalized = NormalizeSemanticTokens(Response);

					const ProviderHandle = ProviderHandleOf(Response);

					const RawResultID =
						Normalized &&
						Normalized.resultId !== undefined &&
						Normalized.resultId !== null
							? String(Normalized.resultId)
							: null;

					let ResultID: string | null = RawResultID;

					if (
						Normalized &&
						RawResultID !== null &&
						ProviderHandle !== undefined
					) {
						// The extHost result id is per-provider-adapter (it
						// restarts at 1 for each handle), so scope it with the
						// provider handle to keep wildcard results unique.
						const ScopedResultID = `${ProviderHandle}:${RawResultID}`;

						SemanticTokenHandles.set(
							ScopedResultID,

							ProviderHandle,
						);

						Normalized.resultId = ScopedResultID;

						ResultID = ScopedResultID;
					}

					CacheSemanticTokens(
						Key,

						RawResultID,

						ResultID,

						ProviderHandle,

						Normalized,

						Previous.raw,
					);

					return Normalized;
				},

				releaseDocumentSemanticTokens: (ResultID: any) => {
					if (ResultID === undefined || ResultID === null) return;

					const Key = String(ResultID);

					for (const [StateKey, State] of SemanticTokenStates) {
						if (State.resultId === Key) {
							SemanticTokenStates.delete(StateKey);
						}
					}

					let ProviderHandle = SemanticTokenHandles.get(Key);

					let ReleaseID: any = /^\d+$/.test(Key) ? Number(Key) : Key;

					const Scoped = /^(\d+):(.+)$/.exec(Key);

					if (Scoped) {
						ProviderHandle = Number(Scoped[1]);

						ReleaseID = /^\d+$/.test(Scoped[2]!)
							? Number(Scoped[2])
							: Scoped[2];
					}

					if (ProviderHandle === undefined) return;

					SemanticTokenHandles.delete(Key);

					ReleaseItem(
						"language:releaseDocumentSemanticTokens",

						ProviderHandle,

						ReleaseID,
					);
				},
			},
		],

		[
			"documentRangeSemanticTokensProvider",

			{
				getLegend: () => SemanticTokenLegend,

				provideDocumentRangeSemanticTokens: async (
					Model: any,

					Range: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return null;

					const Key = SemanticTokenRangeKey(URI, Range);

					const Positions = SemanticTokenRangePositions(Range);

					const Previous = SemanticTokenStates.get(Key);

					const PreviousRaw =
						Previous && Previous.phase !== "TokensRequested"
							? SemanticResultIDOf(Previous.rawResultId)
							: null;

					RequestSemanticTokens(
						Key,

						PreviousRaw,

						Previous?.handle,
					);

					const Payload: Record<string, unknown> = {
						range: Positions,

						uri: URI,
					};

					if (PreviousRaw !== null) {
						Payload["previousResultId"] = PreviousRaw;
					}

					const Response = await InvokeFeature(
						"language:provideDocumentRangeSemanticTokens",

						Payload,

						Token,
					);

					const Normalized = NormalizeSemanticTokens(Response);

					const ProviderHandle = ProviderHandleOf(Response);

					const RawResultID =
						Normalized &&
						Normalized.resultId !== undefined &&
						Normalized.resultId !== null
							? String(Normalized.resultId)
							: null;

					CacheSemanticTokens(
						Key,

						RawResultID,

						RawResultID,

						ProviderHandle,

						Normalized,

						PreviousRaw,
					);

					return Normalized;
				},
			},
		],

		[
			"signatureHelpProvider",

			{
				provideSignatureHelp: async (
					Model: any,

					Position: any,

					Token: any,

					Context: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return undefined;

					const Response = await InvokeFeature(
						"language:provideSignatureHelp",

						{
							context: Context ?? {},

							position: Position0(Position),

							uri: URI,
						},

						Token,
					);

					if (!Response) return undefined;

					const ProviderHandle = ProviderHandleOf(Response);

					return {
						dispose: () => {
							ReleaseItem(
								"language:releaseSignatureHelp",

								ProviderHandle,

								Response.id,
							);
						},

						value: Response,
					};
				},

				signatureHelpRetriggerCharacters: [","],

				signatureHelpTriggerCharacters: ["(", ",", "<"],
			},
		],

		[
			"selectionRangeProvider",

			{
				provideSelectionRanges: async (
					Model: any,

					Positions: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return [];

					return ArrayOf(
						await InvokeFeature(
							"language:provideSelectionRanges",

							{
								positions: (Positions ?? []).map(Position0),

								uri: URI,
							},

							Token,
						),
					);
				},
			},
		],

		[
			"linkedEditingRangeProvider",

			{
				provideLinkedEditingRanges: async (
					Model: any,

					Position: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return null;

					const Response = await InvokeFeature(
						"language:provideLinkedEditingRanges",

						{ position: Position0(Position), uri: URI },

						Token,
					);

					if (!Response) return null;

					let WordPattern: RegExp | undefined;

					const Pattern = Response.wordPattern;

					if (Pattern && typeof Pattern.pattern === "string") {
						try {
							WordPattern = new RegExp(
								Pattern.pattern,

								Pattern.flags ?? "",
							);
						} catch {
							/* malformed pattern - leave undefined */
						}
					}

					return {
						ranges: ArrayOf(Response, "ranges"),

						wordPattern: WordPattern,
					};
				},
			},
		],

		[
			"documentHighlightProvider",

			{
				provideDocumentHighlights: async (
					Model: any,

					Position: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return [];

					return ArrayOf(
						await InvokeFeature(
							"language:provideDocumentHighlights",

							{ position: Position0(Position), uri: URI },

							Token,
						),
					);
				},
			},
		],

		[
			"multiDocumentHighlightProvider",

			{
				provideMultiDocumentHighlights: async (
					Model: any,

					Position: any,

					OtherModels: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return undefined;

					const Response = await InvokeFeature(
						"language:provideMultiDocumentHighlights",

						{
							otherDocuments: (OtherModels ?? [])
								.map(ModelURI)
								.filter((Each: string) => Each.length > 0),

							position: Position0(Position),

							uri: URI,
						},

						Token,
					);

					if (Response === null || Response === undefined) {
						return undefined;
					}

					return MultiDocumentHighlightMapOf(ReviveUris(Response));
				},

				selector: { language: "*" },
			},
		],

		[
			"linkProvider",

			{
				provideLinks: async (Model: any, Token: any) => {
					const URI = ModelURI(Model);

					if (!URI) return undefined;

					const Response = await InvokeFeature(
						"language:provideDocumentLinks",

						{ uri: URI },

						Token,
					);

					if (!Response) return undefined;

					const Links = ArrayOf(Response, "links");

					const ProviderHandle =
						ProviderHandleOf(Response) ??
						ProviderHandleOf(Links[0]);

					return {
						dispose: () => {
							ReleaseItem(
								"language:releaseDocumentLinks",

								ProviderHandle,

								Response.cacheId,
							);
						},

						links: ReviveUris(
							Links.map((Link: any) =>
								WithHandle(Link, ProviderHandle),
							),
						),
					};
				},

				resolveLink: async (Link: any, Token: any) => {
					const Handle = ProviderHandleOf(Link);

					const ID = Link?.cacheId;

					if (Handle === undefined || ID === undefined) return Link;

					const Response = await ResolveItem(
						"language:resolveDocumentLink",

						Handle,

						"id",

						ID,

						Token,
					);

					if (!Response) return Link;

					return MergeDefined(Link, ReviveUris(Response));
				},
			},
		],

		[
			"colorProvider",

			{
				provideColorPresentations: async (
					Color: any,

					Context: any,

					Token: any,
				) => {
					const URI = ModelURI(Context?.document);

					if (!URI) return [];

					const Range = RangeOf(Context?.range);

					if (!Range) return [];

					return ArrayOf(
						await InvokeFeature(
							"language:provideColorPresentations",

							{
								colorInfo: {
									color: ColorTupleOf(Color),

									range: Range,
								},

								uri: URI,
							},

							Token,
						),
					);
				},

				provideDocumentColors: async (Model: any, Token: any) => {
					const URI = ModelURI(Model);

					if (!URI) return [];

					return ArrayOf(
						await InvokeFeature(
							"language:provideDocumentColors",

							{ uri: URI },

							Token,
						),
					).map((Entry: any) => ({
						color: NormalizeColor(Entry?.color),

						range: Entry?.range,
					}));
				},
			},
		],

		[
			"documentDropEditProvider",

			{
				dropMimeTypes: ["*/*"],

				provideDocumentDropEdits: async (
					Model: any,

					Position: any,

					DataTransfer: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return undefined;

					const Response = await InvokeFeature(
						"language:provideDocumentOnDropEdits",

						{
							dataTransfer:
								await DataTransferDTOFrom(DataTransfer),

							position: Position0(Position),

							uri: URI,
						},

						Token,
					);

					if (!Response) return undefined;

					const Edits = DropOrPasteEditsOf(Response, false);

					const ProviderHandle = ProviderHandleOf(Edits[0]);

					return {
						dispose: () => {
							ReleaseItem(
								"language:releaseDocumentOnDropEdits",

								ProviderHandle,

								Edits[0]?._cacheId?.[0],
							);
						},

						edits: Edits.map((Edit: any) =>
							WithHandle(Edit, ProviderHandle),
						),
					};
				},

				providedDropEditKinds: [],

				resolveDocumentDropEdit: async (Edit: any, Token: any) => {
					const Handle = ProviderHandleOf(Edit);

					const ID = Edit?._cacheId;

					if (Handle === undefined || ID === undefined) return Edit;

					const Response = await ResolveItem(
						"language:resolveDropEdit",

						Handle,

						"id",

						ID,

						Token,
					);

					if (!Response) return Edit;

					return MergeDefined(Edit, {
						additionalEdit:
							Response.additionalEdit !== undefined
								? ReviveUris(Response.additionalEdit)
								: Edit.additionalEdit,
					});
				},
			},
		],

		[
			"documentPasteEditProvider",

			{
				copyMimeTypes: ["*/*"],

				pasteMimeTypes: ["*/*"],

				prepareDocumentPaste: async (
					Model: any,

					Ranges: any,

					DataTransfer: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return undefined;

					const Response = await InvokeFeature(
						"language:prepareDocumentPaste",

						{
							dataTransfer:
								await DataTransferDTOFrom(DataTransfer),

							ranges: (Ranges ?? []).map(RangeOf),

							uri: URI,
						},

						Token,
					);

					if (!Response) return undefined;

					return DataTransferFromDTO(Response);
				},

				provideDocumentPasteEdits: async (
					Model: any,

					Ranges: any,

					DataTransfer: any,

					Context: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return undefined;

					const Only = KindValueOf(Context?.only);

					const Response = await InvokeFeature(
						"language:providePasteEdits",

						{
							context: {
								only: Only.length > 0 ? Only : undefined,

								triggerKind: Context?.triggerKind,
							},

							dataTransfer:
								await DataTransferDTOFrom(DataTransfer),

							ranges: (Ranges ?? []).map(RangeOf),

							uri: URI,
						},

						Token,
					);

					if (!Response) return undefined;

					const Edits = DropOrPasteEditsOf(Response, true);

					const ProviderHandle = ProviderHandleOf(Edits[0]);

					return {
						dispose: () => {
							ReleaseItem(
								"language:releasePasteEdits",

								ProviderHandle,

								Edits[0]?._cacheId?.[0],
							);
						},

						edits: Edits.map((Edit: any) =>
							WithHandle(Edit, ProviderHandle),
						),
					};
				},

				providedPasteEditKinds: [],

				resolveDocumentPasteEdit: async (Edit: any, Token: any) => {
					const Handle = ProviderHandleOf(Edit);

					const ID = Edit?._cacheId;

					if (Handle === undefined || ID === undefined) return Edit;

					const Response = await ResolveItem(
						"language:resolvePasteEdit",

						Handle,

						"id",

						ID,

						Token,
					);

					if (!Response) return Edit;

					return MergeDefined(Edit, {
						additionalEdit:
							Response.additionalEdit !== undefined
								? ReviveUris(Response.additionalEdit)
								: Edit.additionalEdit,

						insertText:
							Response.insertText !== undefined
								? Response.insertText
								: Edit.insertText,
					});
				},
			},
		],

		[
			"inlineValuesProvider",

			{
				provideInlineValues: async (
					Model: any,

					ViewPort: any,

					Context: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return [];

					return ArrayOf(
						await InvokeFeature(
							"language:provideInlineValues",

							{
								context: Context ?? {},

								range: RangeOf(ViewPort),

								uri: URI,
							},

							Token,
						),
					);
				},
			},
		],

		[
			"evaluatableExpressionProvider",

			{
				provideEvaluatableExpression: async (
					Model: any,

					Position: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return null;

					return (
						(await InvokeFeature(
							"language:provideEvaluatableExpression",

							{ position: Position0(Position), uri: URI },

							Token,
						)) ?? null
					);
				},
			},
		],

		[
			"newSymbolNamesProvider",

			{
				provideNewSymbolNames: async (
					Model: any,

					Range: any,

					TriggerKind: any,

					Token: any,
				) => {
					const URI = ModelURI(Model);

					if (!URI) return [];

					return ArrayOf(
						await InvokeFeature(
							"language:provideNewSymbolNames",

							{
								range: RangeOf(Range),

								triggerKind: TriggerKind,

								uri: URI,
							},

							Token,
						),
					);
				},

				supportsAutomaticNewSymbolNamesTriggerKind: false,
			},
		],

		[
			"structuralDiffProvider",

			{
				provideStructuralDiff: async (
					OriginalModel: any,

					ModifiedModel: any,

					Context: any,

					Token: any,
				) => {
					const OriginalURI = ModelURI(OriginalModel);

					const ModifiedURI = ModelURI(ModifiedModel);

					if (!OriginalURI || !ModifiedURI) return null;

					return (
						ReviveUris(
							await InvokeFeature(
								"language:provideStructuralDiff",

								{
									context: Context ?? {},

									modifiedUri: ModifiedURI,

									modifiedVersion:
										ModifiedModel?.getVersionId?.(),

									originalUri: OriginalURI,

									originalVersion:
										OriginalModel?.getVersionId?.(),
								},

								Token,
							),
						) ?? null
					);
				},
			},
		],
	];

	// The provider list itself derives from the generated adapter rows; inline
	// implementations are attached by RegistryKey so a policy row without an
	// implementation is not registered.
	const ImplementationByKey = new Map<
		SkyLanguageFeatureRegistryKey,
		any
	>(ProviderImplementations);

	const Providers: Array<readonly [SkyLanguageFeatureRegistryKey, any]> =
		SkyLanguageFeaturesAdapter.ProviderRows.flatMap((Row) => {
			const Implementation = ImplementationByKey.get(Row.RegistryKey);

			return Implementation === undefined
				? []
				: [[Row.RegistryKey, Implementation] as const];
		});

	/** Provider instances keyed by registry name, for metadata refresh. */
	const ProviderLookup: Record<string, any> = {};

	for (const [Key, Provider] of Providers) {
		ProviderLookup[Key] = Provider;
	}

	let LastMetadataRefresh = Number.NEGATIVE_INFINITY;

	let MetadataRefresh: Promise<void> | undefined;

	/** Applies the aggregated Mountain registration metadata to the wildcard providers. */
	const ApplyRegistrationMetadata = (Metadata: any): void => {
		if (!Metadata || typeof Metadata !== "object") return;

		const Legend = Metadata.legend;

		if (Legend && typeof Legend === "object") {
			if (
				Array.isArray(Legend.tokenTypes) &&
				Legend.tokenTypes.length > 0
			) {
				SemanticTokenLegend.tokenTypes = Legend.tokenTypes.map(String);
			}

			if (Array.isArray(Legend.tokenModifiers)) {
				SemanticTokenLegend.tokenModifiers =
					Legend.tokenModifiers.map(String);
			}
		}

		const Completion = Metadata.completion;

		if (
			Array.isArray(Completion?.triggerCharacters) &&
			Completion.triggerCharacters.length > 0
		) {
			const Provider = ProviderLookup["completionProvider"];

			if (Provider) {
				Provider.triggerCharacters =
					Completion.triggerCharacters.map(String);
			}
		}

		const Signature = Metadata.signatureHelp;

		if (Signature && typeof Signature === "object") {
			const Provider = ProviderLookup["signatureHelpProvider"];

			if (Provider) {
				if (
					Array.isArray(Signature.triggerCharacters) &&
					Signature.triggerCharacters.length > 0
				) {
					Provider.signatureHelpTriggerCharacters =
						Signature.triggerCharacters.map(String);
				}

				if (
					Array.isArray(Signature.retriggerCharacters) &&
					Signature.retriggerCharacters.length > 0
				) {
					Provider.signatureHelpRetriggerCharacters =
						Signature.retriggerCharacters.map(String);
				}
			}
		}

		const OnType = Metadata.onTypeFormatting;

		if (
			Array.isArray(OnType?.triggerCharacters) &&
			OnType.triggerCharacters.length > 0
		) {
			const Provider = ProviderLookup["onTypeFormattingEditProvider"];

			if (Provider) {
				Provider.autoFormatTriggerCharacters =
					OnType.triggerCharacters.map(String);
			}
		}

		const Drop = Metadata.documentDropEdit;

		if (Drop && typeof Drop === "object") {
			const Provider = ProviderLookup["documentDropEditProvider"];

			if (Provider) {
				if (
					Array.isArray(Drop.dropMimeTypes) &&
					Drop.dropMimeTypes.length > 0
				) {
					Provider.dropMimeTypes = Drop.dropMimeTypes.map(String);
				}

				if (Array.isArray(Drop.providedDropKinds)) {
					Provider.providedDropEditKinds = Drop.providedDropKinds.map(
						(Kind: any) => KindOf(Kind),
					);
				}
			}
		}

		const Paste = Metadata.documentPasteEdit;

		if (Paste && typeof Paste === "object") {
			const Provider = ProviderLookup["documentPasteEditProvider"];

			if (Provider) {
				if (
					Array.isArray(Paste.copyMimeTypes) &&
					Paste.copyMimeTypes.length > 0
				) {
					Provider.copyMimeTypes = Paste.copyMimeTypes.map(String);
				}

				if (
					Array.isArray(Paste.pasteMimeTypes) &&
					Paste.pasteMimeTypes.length > 0
				) {
					Provider.pasteMimeTypes = Paste.pasteMimeTypes.map(String);
				}

				if (Array.isArray(Paste.providedPasteEditKinds)) {
					Provider.providedPasteEditKinds =
						Paste.providedPasteEditKinds.map((Kind: any) =>
							KindOf(Kind),
						);
				}
			}
		}

		const CodeAction = Metadata.codeAction;

		if (
			Array.isArray(CodeAction?.providedCodeActionKinds) &&
			CodeAction.providedCodeActionKinds.length > 0
		) {
			const Provider = ProviderLookup["codeActionProvider"];

			if (Provider) {
				// Upstream `ICodeActionProviderMetadataDto.providedKinds` is
				// `readonly string[]`: the workbench wraps every entry in
				// `new HierarchicalKind(kind)` when it filters providers. A
				// `KindOf` object here becomes `HierarchicalKind.value`, so
				// `other.value.startsWith(...)` throws. Keep strings.
				Provider.providedCodeActionKinds =
					CodeAction.providedCodeActionKinds.map((Kind: any) =>
						KindValueOf(Kind),
					);
			}
		}
	};

	/** Refreshes the wildcard providers' metadata from Mountain (deduplicated). */
	const RefreshMetadata = (): Promise<void> => {
		if (MetadataRefresh) return MetadataRefresh;

		MetadataRefresh = (async () => {
			try {
				ApplyRegistrationMetadata(
					await Invoke("MountainIPCInvoke", {
						method: "language:getRegistrationMetadata",
						params: [{}],
					}),
				);
			} catch {
				/* non-fatal: keep the conservative defaults */
			} finally {
				MetadataRefresh = undefined;
			}
		})();

		return MetadataRefresh;
	};

	/** Refreshes metadata at most once per second while providers are used. */
	const RefreshMetadataThrottled = (): void => {
		const Now = SystemClock.Uptime();

		if (Now - LastMetadataRefresh < 1000) return;

		LastMetadataRefresh = Now;

		void RefreshMetadata();
	};

	/**
	 * Workspace symbols live on a separate workbench registry
	 * (`WorkspaceSymbolProviderRegistry`), not `ILanguageFeaturesService`; its
	 * `register(provider)` takes the provider as the only argument.
	 */
	let LastWorkspaceSymbolHandle: number | undefined;

	let LastWorkspaceSymbolCacheID: any;

	const WorkspaceSymbolProvider = {
		provideWorkspaceSymbols: async (Query: any, Token: any) => {
			ReleaseItem(
				"language:releaseWorkspaceSymbols",

				LastWorkspaceSymbolHandle,

				LastWorkspaceSymbolCacheID,
			);

			LastWorkspaceSymbolHandle = undefined;

			LastWorkspaceSymbolCacheID = undefined;

			const Response = await InvokeFeature(
				"language:provideWorkspaceSymbols",

				{
					query:
						typeof Query === "string"
							? Query
							: (Query?.query ?? ""),
				},

				Token,
			);

			if (!Response) return [];

			const Symbols = ArrayOf(Response, "symbols");

			const ProviderHandle =
				ProviderHandleOf(Response) ?? ProviderHandleOf(Symbols[0]);

			LastWorkspaceSymbolHandle = ProviderHandle;

			LastWorkspaceSymbolCacheID = Response.cacheId;

			return ReviveUris(
				Symbols.map((Symbol: any) =>
					WithHandle(Symbol, ProviderHandle),
				),
			);
		},

		resolveWorkspaceSymbol: async (Symbol: any, Token: any) => {
			const Handle = ProviderHandleOf(Symbol);

			if (Handle === undefined || Symbol?.cacheId === undefined) {
				return Symbol;
			}

			const Response = await ResolveItem(
				"language:resolveWorkspaceSymbol",

				Handle,

				"symbol",

				Symbol,

				Token,
			);

			if (!Response) return Symbol;

			return MergeDefined(Symbol, ReviveUris(Response));
		},
	};

	/**
	 * Call-hierarchy provider. Roots and traversed items keep the extHost
	 * `_sessionId`/`_itemId` fields and carry `_providerHandle` so the next
	 * traversal and the session release address the right provider.
	 */
	const CallHierarchyProvider = {
		prepareCallHierarchy: async (
			Model: any,

			Position: any,

			Token: any,
		) => {
			const URI = ModelURI(Model);

			if (!URI) return undefined;

			const Response = await InvokeFeature(
				"language:prepareCallHierarchy",

				{ position: Position0(Position), uri: URI },

				Token,
			);

			const Items = ArrayOf(Response);

			if (Items.length === 0) return undefined;

			const ProviderHandle =
				ProviderHandleOf(Items[0]) ?? ProviderHandleOf(Response);

			const Roots = Items.map((Item: any) =>
				WithHandle(ReviveUris(Item), ProviderHandle),
			);

			return {
				dispose: () => {
					for (const Item of Items) {
						ReleaseItem(
							"language:releaseCallHierarchy",

							ProviderHandle,

							Item?._sessionId,
						);
					}
				},

				roots: Roots,
			};
		},

		provideIncomingCalls: async (Item: any, Token: any) => {
			const Handle = ProviderHandleOf(Item);

			const SessionID = Item?._sessionId;

			const ItemID = Item?._itemId;

			if (
				Handle === undefined ||
				SessionID === undefined ||
				ItemID === undefined
			) {
				return undefined;
			}

			return ArrayOf(
				await InvokeFeature(
					"language:provideCallHierarchyIncomingCalls",

					{ handle: Handle, itemId: ItemID, sessionId: SessionID },

					Token,
				),
			).map((Call: any) => ({
				from: WithHandle(ReviveUris(Call?.from), Handle),

				fromRanges: Array.isArray(Call?.fromRanges)
					? Call.fromRanges
					: [],
			}));
		},

		provideOutgoingCalls: async (Item: any, Token: any) => {
			const Handle = ProviderHandleOf(Item);

			const SessionID = Item?._sessionId;

			const ItemID = Item?._itemId;

			if (
				Handle === undefined ||
				SessionID === undefined ||
				ItemID === undefined
			) {
				return undefined;
			}

			return ArrayOf(
				await InvokeFeature(
					"language:provideCallHierarchyOutgoingCalls",

					{ handle: Handle, itemId: ItemID, sessionId: SessionID },

					Token,
				),
			).map((Call: any) => ({
				fromRanges: Array.isArray(Call?.fromRanges)
					? Call.fromRanges
					: [],

				to: WithHandle(ReviveUris(Call?.to), Handle),
			}));
		},
	};

	/** Type-hierarchy provider with the same session/handle stamping. */
	const TypeHierarchyProvider = {
		prepareTypeHierarchy: async (
			Model: any,

			Position: any,

			Token: any,
		) => {
			const URI = ModelURI(Model);

			if (!URI) return undefined;

			const Response = await InvokeFeature(
				"language:prepareTypeHierarchy",

				{ position: Position0(Position), uri: URI },

				Token,
			);

			const Items = ArrayOf(Response);

			if (Items.length === 0) return undefined;

			const ProviderHandle =
				ProviderHandleOf(Items[0]) ?? ProviderHandleOf(Response);

			const Roots = Items.map((Item: any) =>
				WithHandle(ReviveUris(Item), ProviderHandle),
			);

			return {
				dispose: () => {
					for (const Item of Items) {
						ReleaseItem(
							"language:releaseTypeHierarchy",

							ProviderHandle,

							Item?._sessionId,
						);
					}
				},

				roots: Roots,
			};
		},

		provideSubtypes: async (Item: any, Token: any) => {
			const Handle = ProviderHandleOf(Item);

			const SessionID = Item?._sessionId;

			const ItemID = Item?._itemId;

			if (
				Handle === undefined ||
				SessionID === undefined ||
				ItemID === undefined
			) {
				return undefined;
			}

			return ArrayOf(
				await InvokeFeature(
					"language:provideTypeHierarchySubtypes",

					{ handle: Handle, itemId: ItemID, sessionId: SessionID },

					Token,
				),
			).map((Each: any) => WithHandle(ReviveUris(Each), Handle));
		},

		provideSupertypes: async (Item: any, Token: any) => {
			const Handle = ProviderHandleOf(Item);

			const SessionID = Item?._sessionId;

			const ItemID = Item?._itemId;

			if (
				Handle === undefined ||
				SessionID === undefined ||
				ItemID === undefined
			) {
				return undefined;
			}

			return ArrayOf(
				await InvokeFeature(
					"language:provideTypeHierarchySupertypes",

					{ handle: Handle, itemId: ItemID, sessionId: SessionID },

					Token,
				),
			).map((Each: any) => WithHandle(ReviveUris(Each), Handle));
		},
	};

	/** Register every provider whose registry is exposed. */
	const TryRegisterAll = (): boolean => {
		const Services = (GetServices() as any) ?? {};

		const LanguageFeatures = Services.LanguageFeatures;

		const CallHierarchyRegistry =
			Services.CallHierarchyProviderRegistry ??
			Services.callHierarchyProvider ??
			LanguageFeatures?.callHierarchyProvider;

		const TypeHierarchyRegistry =
			Services.TypeHierarchyProviderRegistry ??
			Services.typeHierarchyProvider ??
			LanguageFeatures?.typeHierarchyProvider;

		let Registered = 0;

		/** Registers on a selector-keyed `LanguageFeatureRegistry`. */
		const Register = (
			Registry: any,

			Provider: any,

			RegistryKey: string,
		): void => {
			if (!Registry || typeof Registry.register !== "function") return;

			const Accepted =
				GlobalProviderRegistrationBroker.ReplaceLanguageFeature(
					`registry:${RegistryKey}`,

					"Sky/Bridge",
				);

			if (!Accepted.Ok) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					`provider registration refused key=${RegistryKey} code=${Accepted.Refusal.Code} message=${Accepted.Refusal.Message}`,

					{
						Source: "InstallLanguageFeatures.ts:3786",
						Tag: "language-features",
					},
				);

				return;
			}

			try {
				const Registration = Registry.register(Selector, Provider);

				if (Registration && typeof Registration.dispose === "function")
					Registrations.push(Registration);

				// Runtime effect ledger: one ProviderRegistered effect per
				// accepted registration, correlated by the provider handle
				// (else a sequence key).
				const Handle =
					Provider?._providerHandle ??
					Provider?.providerHandle ??
					Provider?.handle ??
					Provider?.id;

				const ProviderID = String(
					Handle ?? `language-features:${Registered}`,
				);

				RecordEffect("ProviderRegistered", {
					id: ProviderID,

					requestId: ProviderID,
				});

				Registered += 1;
			} catch {
				GlobalProviderRegistrationBroker.ReleaseLanguageFeature(
					`registry:${RegistryKey}`,
				);

				/* registration may throw if the service is torn down */
			}
		};

		/**
		 * Registers on a provider-only registry (`WorkspaceSymbolProviderRegistry`):
		 * `register(provider)` takes the provider as its only argument, so the
		 * selector-keyed `Register` above would register the selector object
		 * instead of the provider.
		 */
		const RegisterProvider = (
			Registry: any,

			Provider: any,

			RegistryKey: string,
		): void => {
			if (!Registry || typeof Registry.register !== "function") return;

			const Accepted =
				GlobalProviderRegistrationBroker.ReplaceLanguageFeature(
					`registry:${RegistryKey}`,

					"Sky/Bridge",
				);

			if (!Accepted.Ok) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					`provider registration refused key=${RegistryKey} code=${Accepted.Refusal.Code} message=${Accepted.Refusal.Message}`,

					{
						Source: "InstallLanguageFeatures.ts:3848",
						Tag: "language-features",
					},
				);

				return;
			}

			try {
				const Registration = Registry.register(Provider);

				if (Registration && typeof Registration.dispose === "function")
					Registrations.push(Registration);

				const ProviderID = String(
					Provider?._providerHandle ??
						Provider?.providerHandle ??
						Provider?.handle ??
						Provider?.id ??
						`language-features-provider:${Registered}`,
				);

				RecordEffect("ProviderRegistered", {
					id: ProviderID,

					requestId: ProviderID,
				});

				Registered += 1;
			} catch {
				GlobalProviderRegistrationBroker.ReleaseLanguageFeature(
					`registry:${RegistryKey}`,
				);

				/* registration may throw if the service is torn down */
			}
		};

		const ProvidersByKey = new Map<SkyLanguageFeatureRegistryKey, any>(
			Providers,
		);

		for (const Row of SkyLanguageFeaturesAdapter.ProviderRows) {
			const Provider = ProvidersByKey.get(Row.RegistryKey);

			if (Provider)
				Register(
					LanguageFeatures?.[Row.RegistryKey],

					Provider,

					Row.RegistryKey,
				);
		}

		RegisterProvider(
			Services.WorkspaceSymbolProviderRegistry,

			WorkspaceSymbolProvider,

			"workspaceSymbolProvider",
		);

		Register(
			CallHierarchyRegistry,

			CallHierarchyProvider,

			"callHierarchyProvider",
		);

		Register(
			TypeHierarchyRegistry,

			TypeHierarchyProvider,

			"typeHierarchyProvider",
		);

		return Registered > 0;
	};

	if (!TryRegisterAll()) {
		OnServicesReady(() => {
			TryRegisterAll();

			void RefreshMetadata();
		});
	} else {
		void RefreshMetadata();
	}

	if (typeof RegisterCleanup === "function") {
		RegisterCleanup(DisposeRegistrations);
	} else if (typeof window !== "undefined") {
		window.addEventListener("pagehide", DisposeRegistrations, {
			once: true,
		});
	}
};
