/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures.ts: thin router over the wildcard language-feature provider leaves.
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
 *   symbol names, structural diff, workspace symbols and - when the workbench
 *   exposes the module registries - call hierarchy and type hierarchy).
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
 * - Implementation lives under `InstallLanguageFeatures/`: the installer and
 *   helpers in `Function/`, the per-registry wildcard providers in `Provider/`,
 *   the generated-keyed provider table in `Value/ProviderImplementations.ts`,
 *   and the semantic-token cache types in `Type/`.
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

export { default } from "./InstallLanguageFeatures/Function/InstallLanguageFeatures.js";
