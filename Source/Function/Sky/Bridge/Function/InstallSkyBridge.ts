/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge.ts: installs the `sky://` event bridge from Mountain to the VS Code workbench.
 *
 * @module Bridge/Function/InstallSkyBridge
 *
 * ## Contract
 *
 * - `InstallSkyBridge() -> Promise<void>`: installs every `sky://*` listener once and resolves when the install (including the replay drain) finishes; concurrent calls share one in-flight promise.
 * - MUST skip installation and resolve when `Disable` is `"true"`, `true` or `"1"` in `import.meta.env`, or `"1"`/`"true"` in `localStorage`.
 * - MUST register each channel through `Register`, which wraps the handler in a try/catch, reports a thrown handler with `RecordDiagnostic`, and records the channel in `FailedChannels` when `listen()` rejects.
 * - MUST keep exactly one listener per `sky://` channel: a channel already registered in this install pass is reported through `RecordDiagnostic` and skipped (the first owner wins; `InstallSkyBridge.ts` registers its own tree-view/native channels before the sub-installers run).
 * - MUST preserve the `cel:*` DOM mirror of channels removed from `InstallFanOut`: `Register` relays `DiagnosticsChanged`, `EditorApplyEdits`/`EditorOpenDocument`/`EditorSaveAll`, `OutputReplace` and `StatusBarDispose`/`StatusBarDisposeEntry`/`StatusBarSetEntry` after the dedicated handler runs; the direct tree-view/native handlers relay `cel:tree-view:reveal`, `cel:tree-view:refresh` and `cel:native:openExternal`.
 * - MUST run each sub-installer through `RunInstaller` so one failure is logged and recorded without stopping the rest.
 * - MUST defer the replay drain while any channel or installer failed, retrying the failed wiring on a bounded 250 ms timer (40 attempts): failed channels keep their attach closure and failed installers keep their thunk; once both sets are empty the buffered events replay exactly once. When the retry budget is spent the drain stays skipped and the incomplete bridge is logged.
 * - Routes `sky://tree-view/reveal` to `Views.openView` and relays `cel:tree-view:reveal` for the item reveal, `sky://tree-view/refresh` to `TreeViewByViewID(...).refresh()`, and `sky://native/openExternal` to `window.open(url, "_blank", "noopener,noreferrer")`.
 * - Attaches the tree-view options and `ITreeView.dragAndDropController` from the `cel:tree-view:create` payload (`showCollapseAll`, `canSelectMany`, `manuallyManageCheckboxes`, `dragMimeTypes`, `dropMimeTypes`, `hasHandleDrag`, `hasHandleDrop`) and clears the controller on `cel:tree-view:dispose`; drag/drop calls travel through `cocoon:request` methods `tree.handleDrag`/`tree.handleDrop` and the `cocoon:notify` method `tree.releaseDragOperation`. A create payload whose view is not resolvable yet keeps its options and is re-applied on `cel:services-ready` and a bounded 250 ms retry (40 attempts), so the toolbar flags and drag/drop controller are not lost when the pane is registered late.
 * - Retains every `asFile()` entry of a `tree.handleDrop` transfer under its `requestId` and `fileData.id` until the drop request settles, and answers `sky://tree-view/resolveDropFileData` UI requests with `{ buffer: base64 }` (or `null` when the request, view or file is unknown) through `ResolveUIRequest`.
 * - `GetServices()` exposes the workbench service bag under canonical aliases (`ViewsService`, `QuickInputService`, `ProgressService`, `EditorService`, `CommandService`, `SCMService`, `Tests`, `DecorationsService`, `OutputService`) without overwriting an exposed key, and `GetOrCreateChannel` registers the descriptor with `IOutputChannelRegistry` when that service is exposed before creating the live channel.
 * - Also invokes `Bridge/InstallLanguageFeatures.ts` and `Bridge/InstallInlineCompletions.ts` in every mode; both installers remain invoked but become no-ops for provider registration under native extension-host RPC (`__LAND_EXTHOST_NATIVE_RPC__` true), where Cocoon raw-relays the stock `MainThreadLanguageFeatures` `$register*`/`$emit*` rows to the stock renderer and the stock renderer is the single owner. In non-native shells only, Sky registers the wildcard Monaco providers as an explicit fallback. The inline-completions unification-state relay stays active in both modes; both installers are non-fatal.
 * - Extension tunnel providers are owned by the stock renderer's `MainThreadTunnelService` (`api/browser/mainThreadTunnelService.ts`, registered by `api/browser/extensionHost.contribution.ts` in the web workbench graph): it installs the provider on the workbench `ITunnelService` (`workbench/services/tunnel/browser/tunnelService.ts`) and calls `ExtHostTunnelService.$forwardPort`/`$closeTunnel` over the Cocoon-backed ext-host RPC port. Sky installs no tunnel bridge; the `remoteTunnel:*` IPC channels and the built-in `tunnel-forwarding` extension's proposed API are disabled (no tunnel service, CLI or GitHub credentials are shipped).
 * - Chat and language models are owned by the stock renderer, not a Sky bridge: Cocoon raw-relays `MainThreadChatAgents2`, `MainThreadChatSessions` and `MainThreadLanguageModels` frames to the stock workbench customers (`api/browser/mainThreadChatAgents2.ts`, `mainThreadChatSessions.ts` and `mainThreadLanguageModels.ts`), which own participant registration, completion providers, participant detection, session customization, feedback/action events, question-carousel answers and `$releaseSession` directly. The product declares no `defaultChatAgent` and Land ships no chat model backend or Copilot extension, and no `chat.disableAIFeatures` policy is injected; the stock workbench activates chat when an installed extension registers a default chat participant with a language-model provider pointed at the configured model endpoint, and keeps its own honest unavailable state when none is configured.
 * - Installs the comment-state mirror and viewlet bridge through `Bridge/InstallComments.ts`: `sky://comments/threads-changed` updates an in-memory controller/thread mirror, fans out `cel:comments:threads-changed`, and (when `__CEL_SERVICES__.Comment`/`CommentService` exposes `ICommentService`) registers bridge controllers and applies `updateComments` so the workbench Comments viewlet paints the mirrored threads. `revealThread` becomes the active/current thread; pre-install state is replayed by fetching Mountain's `sky:comments:snapshot` command on install and `cel:services-ready` (`CommentLoaded` -> `Synced`), and a local `__CEL_COMMENTS_SEED__`/`cel:comments:seed` seed remains supported.
 * - Installs the notebook lifecycle mirror through `Bridge/InstallNotebooks.ts`: `sky://notebook/opened`, `sky://notebook/closed` and `sky://notebook/cell-status-bar` fan out as `cel:notebook:*` DOM events and the installer binds opened notebooks to the workbench notebook services exposed on `__CEL_SERVICES__` (`cel:notebook:bound`). Under native extension-host RPC the installer yields every ext-host notebook flow to the stock renderer (`MainThreadNotebookDocuments`/`Editors`/`Kernels`/`Renderers`/`Notebooks`; all `MainThreadNotebook*` rows are `StockRenderer`, `MountainForward=false`); only in the non-native fallback does it forward editor properties and workbench model edits to Cocoon (raw events converted exactly like stock `MainThreadNotebookDocuments`, including kinds 8/9 outputs and the workbench `versionId`), forward `cel:notebook:close` to Mountain's `sky:notebook:closed` IPC command, and drive kernel source-action/variable pulls and renderer messages through Mountain's `sky:notebook:*` IPC commands. The dead kernel and document/editor-property channels were removed.
 * - Also runs the shipped icon-theme fallback through `Bridge/InstallIconThemes.ts`: when the workbench `fileIconThemeRegistry` / `productIconThemeRegistry` have no contributions, it locates the shipped extensions root with one existence probe and appends the compile-time color/file-icon/product-icon theme rows from the generated `Generated/Asset/Themes.ts` table (`Maintain.AssetTables`; labels already resolved from `package.nls.json`) through the registry's own `onThemes`, then restores the configured theme. No `package.json` or `package.nls.json` is read or parsed at runtime. Non-fatal and skipped when the extension registry already registered that extension.
 * - Sets `window.__CEL_SKY_BRIDGE_CLEANUP__`, which unlistens every registered channel, and calls it on `pagehide` (`unload` is blocked by the Permissions Policy). The cleanup pass sets `window.__LAND_FORCE_POSTMESSAGE_IPC__ = true` so Tauri's IPC script routes the synchronous unlisten burst through the postMessage transport instead of starting fetches that the navigation aborts.
 * - `RendererBridge` (`TauriBridge` default, `gRPCBridge` for
 *   `Transport=VinegRPC|VinegRPCWeb`, `BrowserBridge` for a browser route
 *   without Tauri/gRPC) is selected at route time by `SelectRendererBridge`
 *   from Wind's `SelectTransport(WindRoute)`: the Tauri bridge wraps the host
 *   `invoke`/`listen` unchanged, the gRPC bridge maps `MountainIPCInvoke` to
 *   `RendererService.Call` (or the `OpenStream` session) and `Listen` to
 *   `RendererService.Watch`, and the browser bridge uses the
 *   `__LAND_BROWSER_HOST__` hook, a Tauri webview's event listener or DOM
 *   events. `Register` listens through `Renderer.Listen`.
 * - `LoadgRPCRendererClient` reads the renderer endpoint/token/shell injected by
 *   Mountain's `WindowBuild` (`window.__LAND_GRPC_ENDPOINT__`,
 *   `window.__LAND_GRPC_TOKEN__`, `window.__LAND_GRPC_SHELL__`), a host object
 *   (`__LAND_HOST__.gRPCEndpoint`/`gRPCToken`) or the process environment and
 *   passes them to `CreategRPCChannelClient({ Endpoint, Token, Shell })`; the
 *   token is never read from the page URL.
 * - The selected host is installed once before workbench boot as
 *   `globalThis.__LAND_HOST__` (the bridge object) with
 *   `globalThis.__LAND_HOST_INVOKE__` set to its `Invoke` port: Rest's
 *   `__LAND_HOST_INVOKE__` boot/enablement programs resolve through that host
 *   on every route, so a Tauri route with `VinegRPC`/`VinegRPCWeb` sends
 *   workbench calls over gRPC instead of Tauri IPC. `InstallHost()` is
 *   idempotent and `ResolveHost()` reads the installed host.
 * - `invoke` is `CorrelateInvoke(Renderer.Invoke)`: every Mountain call carries a correlation id.
 *
 * - Implementation lives under `InstallSkyBridge/`: the installer entry and shared leaves in `Function/`, channel registration and handler leaves in `Function/Channels/`, installer dispatch and launcher leaves in `Function/Installers/`, tree-view drag/drop leaves in `Function/TreeView/`, replay/retry leaves in `Function/Replay/`, diagnostics leaves in `Function/Diagnostics/`, the output-channel leaf in `Function/Output/`, cleanup leaves in `Function/Cleanup/`, service/session/state types in `Type/`, and module-state and constant values in `Value/`.
 * ## Limits
 *
 * - Event URIs come from Wind's `SkyEvent` table, the TypeScript mirror of Mountain's `SkyEvent` enum; channel-to-handler coverage lives in the sub-installers under `Bridge/`.
 * - Consumer-presence tracking and the services probe are diagnostics-only: they load at idle time and are skipped in a production build (`import.meta.env.PROD`).
 * - An exception thrown by a registered handler is reported to Mountain and swallowed; it does not reach the Tauri listener loop.
 * - `IOutputChannelRegistry` and `IDecorationsService` are exposed by `Rest`'s `CELExposeAccessor` as `OutputChannelRegistry` and `Decorations`/`DecorationsService`; the registry path is live when those keys appear in `__CEL_SERVICES__` and stays dormant on a host that omits them.
 */

export { default } from "./InstallSkyBridge/Function/InstallSkyBridge.js";

export { default as InstallTreeViewDOM } from "./InstallSkyBridge/Function/TreeView/InstallTreeViewDOM.js";
