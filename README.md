# **Sky**

**Plane / Owner** - Product plane, owner `Sky`: consumes observed/classified
`RouteState` rows and generated contracts; never reads `Research/Keys`, driver
crates or `Research/` artifacts; boundary audited by `Maintain::Boundary`
(`MaintainBoundary` / `ElementBoundary` gates).

<table>
	<tr>
		<td>
			<a href="https://github.com/CodeEditorLand/Sky" target="_blank">
				<picture>
					<source media="(prefers-color-scheme: dark)" srcset="https://img.shields.io/github/last-commit/CodeEditorLand/Sky?label=Update&color=black&labelColor=black&logoColor=white&logoWidth=0" />
					<source media="(prefers-color-scheme: light)" srcset="https://img.shields.io/github/last-commit/CodeEditorLand/Sky?label=Update&color=white&labelColor=white&logoColor=black&logoWidth=0" />
					<img src="https://img.shields.io/github/last-commit/CodeEditorLand/Sky?label=Update&color=black&labelColor=black&logoColor=white&logoWidth=0" alt="Update" title="Update" />
				</picture>
			</a>
			<br />
			<a href="https://github.com/CodeEditorLand/Sky" target="_blank">
				<picture>
					<source media="(prefers-color-scheme: dark)" srcset="https://img.shields.io/github/issues/CodeEditorLand/Sky?label=Issue&color=black&labelColor=black&logoColor=white&logoWidth=0" />
					<source media="(prefers-color-scheme: light)" srcset="https://img.shields.io/github/issues/CodeEditorLand/Sky?label=Issue&color=white&labelColor=white&logoColor=black&logoWidth=0" />
					<img src="https://img.shields.io/github/issues/CodeEditorLand/Sky?label=Issue&color=black&labelColor=black&logoColor=white&logoWidth=0" alt="Issue" title="Issue" />
				</picture>
			</a>
		</td>
		<td>
			<a href="https://github.com/CodeEditorLand/Sky" target="_blank">
				<picture>
					<source media="(prefers-color-scheme: dark)" srcset="https://img.shields.io/github/stars/CodeEditorLand/Sky?style=flat&label=Star&logo=github&color=black&labelColor=black&logoColor=white&logoWidth=0" />
					<source media="(prefers-color-scheme: light)" srcset="https://img.shields.io/github/stars/CodeEditorLand/Sky?style=flat&label=Star&logo=github&color=white&labelColor=white&logoColor=black&logoWidth=0" />
					<img src="https://img.shields.io/github/stars/CodeEditorLand/Sky?style=flat&label=Star&logo=github&color=black&labelColor=black&logoColor=white&logoWidth=0" alt="Star" title="Star" />
				</picture>
			</a>
			<br />
			<a href="https://github.com/CodeEditorLand/Sky" target="_blank">
				<picture>
					<source media="(prefers-color-scheme: dark)" srcset="https://img.shields.io/github/downloads/CodeEditorLand/Sky/total?label=Download&color=black&labelColor=black&logoColor=white&logoWidth=0" />
					<source media="(prefers-color-scheme: light)" srcset="https://img.shields.io/github/downloads/CodeEditorLand/Sky/total?label=Download&color=white&labelColor=white&logoColor=black&logoWidth=0" />
					<img src="https://img.shields.io/github/downloads/CodeEditorLand/Sky/total?label=Download&color=black&labelColor=black&logoColor=white&logoWidth=0" alt="Download" title="Download" />
				</picture>
			</a>
		</td>
	</tr>
</table>

The `Astro`-based UI Component Layer for `Land`.

> **`Sky` renders `VS Code`'s core `workbench` inside a `Tauri` WebView,
> surrounded by `Astro` pages and a bi-directional event bridge to `Mountain`.
> Every shell - Browser, BrowserProxy, Electron, Mountain, Node, the bundled
> variants and `Mountain/WebviewHost` - loads the same workbench tree from
> `@codeeditorland/rest`.**

_"`Wind` is the renderer `Electron` → `Tauri` compatibility layer; state flows
from `Mountain` through `Wind` into the DOM, not the other way around."_

[![License: CC0-1.0](https://img.shields.io/badge/License-CC0_1.0-lightgrey.svg)](https://github.com/CodeEditorLand/Sky/tree/Current/LICENSE)
[![Astro Version](https://img.shields.io/badge/Astro-7.x-blue.svg)](https://www.npmjs.com/package/astro)
[![Vite Version](https://img.shields.io/badge/Vite-8.x-blueviolet.svg)](https://www.npmjs.com/package/vite)
[![TypeScript Version](https://img.shields.io/badge/TypeScript-7.x-blue.svg)](https://www.npmjs.com/package/typescript)

**[Architecture](https://github.com/CodeEditorLand/Sky/tree/Current/Documentation/GitHub/Architecture.md)** 🗺️

---

## Overview 📋

`Sky` is the declarative **UI component layer** of the `Land` Code Editor. Built
with the `Astro` framework, `Sky` renders the editor interface inside the
`Tauri` WebView alongside `Wind`. The editor interface comprises:

- Editor
- Side bar
- Activity bar
- Status bar
- Panels

`Sky` operates within the `Tauri` WebView and consumes state and services from
the `Wind` service layer to display and manage the editor's visual presentation.

`Sky` loads `VS Code`'s core `workbench` from `@codeeditorland/rest` and
surrounds it with `Astro` pages, a `Tauri` event bridge (`SkyBridge`), and a
`Vite`/`Rollup` compilation pipeline that pre-compiles each bundled variant into
a chunk. The shells are components under `Source/Shell/`; the only routes are
`Source/pages/index.astro` (the app's own entry, whose workbench layout is
selected through `Shell/RouteShell`), `Source/pages/[...Variant].astro` (one
page per variant, emitted by `getStaticPaths` from `RouteShell.PagesFor`) and
`Source/pages/Isolation.astro` (the Tauri isolation hook).
`Source/Shell/RouteShell.ts` holds the shell table as a mapping onto Wind's
single Route manifest (`@codeeditorland/wind/Target/Configuration/Route.js` +
`RouteCatalog.js`), so the route that emits pages and the page that renders a
component cannot drift.

Sky is what users see when they open Land. It renders the full `VS Code`
workbench: the editor, side bar, activity bar, status bar and panels. Themes,
icons and UI contributions from extensions appear in the same places they do in
`VS Code`.

The same codebase renders every shell. Users can run Land in the desktop window,
in the browser, or through a node-served page. Each shell loads the same
workbench tree.

`Sky` is engineered to:

1. **Render the Editor UI** - Display the full `VS Code` `workbench` with high
   visual fidelity inside a `Tauri` WebView, supporting themes, icons, and
   extension-provided UI contributions.
2. **Bridge Events Bi-Directionally** - Route the 182 generated `sky://`
   channels in `Function/Generated/SkyChannels.ts` between `Mountain` (Rust
   backend) and the `workbench` (JavaScript frontend) through `SkyBridge`,
   enabling real-time command dispatch, status updates, and UI state
   synchronization. `SkyBridge` is currently excluded from CI; its source is
   retained and it is not on the required CI path for now.
3. **Support Every Shell Variant** - Provide Browser, BrowserProxy, Electron,
   Mountain, Node, the four Bundled variants and `Mountain/WebviewHost` from one
   codebase, selected at build time via `Variant` (or the legacy boolean flags)
   with conditional dynamic imports.
4. **Optimize Delivery** - Use `Astro`'s static generation and selective
   hydration to minimize JavaScript payload, with `@playform/compress` and
   `@playform/inline` for post-build optimization.

```mermaid
graph LR
    SKY["Sky<br/>Astro UI layer<br/>Tauri WebView"] --> WIND["Wind<br/>Electron→Tauri compatibility layer"]
    SKY --> REST["Rest<br/>workbench tree"]
    SKY --> BRIDGE["SkyBridge<br/>event router"]
    BRIDGE --> MOUNTAIN["Mountain<br/>Rust backend"]
    WIND --> MOUNTAIN
```

---

## Key Features 🌌

- **Shell Variants, Routed Once.**

    Ten variants are declared in `Source/Shell/RouteShell.ts` as `ShellTable`.
    Each row maps a shell onto Wind's single Route manifest
    (`RouteCatalog[RouteID].Shape` - `Shell`/`Workbench`/`ExtensionHost`/
    `Transport`/`Compile` are read, never copied) plus the route ids the shell
    serves, its page URL and its bundled pack. `Source/Shell/Variants.ts` is a
    thin facade over `RouteShell`. `Source/pages/[...Variant].astro` emits pages
    from `PagesFor()` - the selected variant, or for `LandRoute` the route's
    shell page plus `Mountain/WebviewHost` for Tauri routes and the matching
    bundled page when `Boot=true` and `Pack` lists it. `Active()` resolves
    `Variant` (name or alias, case-insensitive), else `LandRoute` through Wind's
    `ResolveRoute`, else the legacy `Mountain`/`Electron`/`BrowserProxy` flags,
    else `Browser`. The workbench layout (`WorkbenchTypeOf`), embedder
    (`EmbedderOf`) and bundled pack (`BundledVariantFor`) derive from the row's
    Wind route shape. `RouteShell` is the only shell module that reads the
    shell/variant env flags. The pages and `Shell/*.astro` import its helpers,
    and an unknown `Variant` is a build error naming the known variants rather
    than an empty shell. `astro.config.ts` consumes `RouteShell` too:
    `BundledVariants` is `BundledPages`, `Pack` is parsed by `PackList` (unknown
    pack names refused naming the known packs), `PackForRoute` derives the packs
    from `LandRoute` when `Pack` is unset, and an explicit `Variant` is
    canonicalised/validated through `Canonical` before any page builds.

| Variant                  | Description                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- |
| **Browser**              | Browser workbench, no backend providers (A1)                                                                  |
| **BrowserProxy**         | Browser workbench with the Mountain service proxy                                                             |
| **Electron**             | Electron workbench with WKWebView polyfills (`requestIdleCallback`, `queryLocalFonts`, `__name`, `Blob`) (A3) |
| **Mountain**             | Browser workbench with Mountain-backed providers via the full IPC chain (A2, recommended)                     |
| **Node**                 | Node-served product shell: renders the workbench template at `out/vs/code/browser/workbench/workbench.html`   |
| **Bundled/Browser**      | Pre-compiled browser chunk under `Target/Static/Bundled/`                                                     |
| **Bundled/Electron**     | Pre-compiled Electron chunk                                                                                   |
| **Bundled/Sessions**     | Bundled sessions entry                                                                                        |
| **Bundled/Workbench**    | Bundled workbench entry                                                                                       |
| **Mountain/WebviewHost** | Shell page for `Tauri` extension webview windows, served at `/Mountain/WebviewHost.html`                      |

- **Node Shell as Declared Facts.**

    `Source/Shell/Node.astro` renders from `Source/Shell/Node.ts`, which
    declares what a node-served page must agree with the server about:
    `BaseSlot` (`WORKBENCH_WEB_BASE_URL`), `Entry`
    (`out/vs/code/browser/workbench/workbench.js`), `Placement`
    (`out/vs/code/browser/workbench/workbench.html`), the six `Slots`
    `renderWorkbenchTemplate` substitutes (`WORKBENCH_WEB_BASE_URL`,
    `WORKBENCH_WEB_CONFIGURATION`, `WORKBENCH_NLS_URL`,
    `WORKBENCH_NLS_FALLBACK_URL`, `WORKBENCH_AUTH_SESSION`,
    `WORKBENCH_SCRIPT_NONCE`), `Style`
    (`out/vs/code/browser/workbench/workbench.css`) and `TemplateFile`
    (`vs/code/browser/workbench/workbench.html`). The page and Rest's placement
    read the same declaration, and a missing slot is checked rather than
    trusted.

- **SkyBridge Event Router.**

    `Source/Function/Sky/Bridge.ts` (2,039 lines) subscribes to `Mountain`'s
    `sky://` events and routes them to `VS Code` workbench APIs or direct DOM
    updates. It has one submodule per concern under
    `Source/Function/Sky/Bridge/`: `ApplyHTMLToWebView`, `BuildOpenArg`,
    `CelDispatchTracking`, `Correlation`, `Diagnostic`, `InstallBootMarks`,
    `InstallCommands`, `InstallComments`, `InstallDeadChannelListeners`,
    `InstallDebug`, `InstallDiagnostics`, `InstallEditorAndOutput`,
    `InstallEditorOperations`, `InstallFanOut`, `InstallInlineCompletions`,
    `InstallLanguageFeatures`, `InstallProgressTerminalWorkSpace`, `InstallSCM`,
    `InstallSearch`, `InstallSimpleRelays`, `InstallStatusbar`,
    `InstallTasksAndDecorations`, `InstallTests`, `InstallTreeView`,
    `InstallUIRequests`, `InstallWebView`, `Notification`, `OutputChannels`,
    `ProbeServices`, `Progress`, `Relay`, `ReplayEvents` and the `Services.d.ts`
    service-bag declaration. Channel names are not hand-typed: `Bridge.ts`
    imports `SkyEvent` from `@codeeditorland/wind/Target/IPC/SkyEvent.js`, the
    TS mirror of `Common/IPC/SkyEvent.rs`, so drift against Mountain's Rust enum
    fails at type-check time. Duplicate bridge installs are pruned and a
    `RegisteredChannels` guard rejects an unregistered channel listener, so a
    second workbench bootstrap cannot double-subscribe. Bridge depth:
    `InstallComments` registers one bridge `ICommentController` per Mountain
    controller with `__CEL_SERVICES__.Comment`/`CommentService`
    (`ICommentService` exposed by Rest `CELExposeAccessor`), feeds
    `updateComments`, seeds from `__CEL_COMMENTS_SEED__`/`cel:comments:seed` and
    forwards the active thread (`setCurrentCommentThread` /
    `setActiveCommentAndThread`); `InstallProgressTerminalWorkSpace` verifies
    the Mountain `shellIntegrationNonce` for `isTrusted`, retries idempotent
    terminal-state invokes, buffers pre-create/custom-PTY output and creates
    workbench contributed-profile entries; `InstallSearch` forwards the AI
    settings-search cancellation token (`{ cancel: true, searchId }`);
    `InstallEditorOperations` paints editor inset view zones through the exposed
    `IWebviewService` (`Webview`/`WebviewService`); and `InstallUIRequests`
    handles the dedicated `sky://quickpick/hide` / `sky://input-box/hide`
    channels (`hide()` keeps the session, `dispose()` removes it), with the
    bridge omitting 19 dead forward-compat quick-input alias listeners. Bridge
    depth: `InstallEditorOperations` registers `sky://editor/tab-close` /
    `sky://editor/tab-group-close` and closes through the exposed `EditorGroups`
    (`closeEditors` / `closeAllEditors` / `removeGroup`), and its tab snapshot
    sends the per-tab `AnyInputDto` `input` descriptor (`DescribeTabInput`
    covers every `TabInputKind`); `InstallComments` replays Mountain's state
    through `sky:comments:snapshot` (`CommentsProvider::CommentsSnapshot`) on
    install and `cel:services-ready`; `InstallNotebooks` forwards
    `sky://notebook/editor-properties-changed` / `document-changed` to
    `ExtHostNotebookEditors$acceptEditorPropertiesChanged` and
    `ExtHostNotebookDocuments$acceptModelChanged`; `InstallTreeView` emits the
    workbench `{ light, dark }` icon pair from Cocoon's `iconDark`; and
    `InstallLanguageFeatures` registers `WorkspaceSymbolProvider` on the exposed
    `WorkspaceSymbolProviderRegistry` for quick open. `workspace.save(uri)` /
    `saveAs(uri)` target `ITextFileService` through the exposed
    `TextFileService` / `textFileService`. Bridge depth:
    `InstallEditorAndOutput.EditorOpenDocument` accepts the
    `{ RequestIdentifier, Payload }` wrapper and bare `{ uri, viewColumn }`
    objects, resolves the round-trip once, sends external schemes
    (`http`/`https`/`mailto`/…) to `nativeHost:openExternal`, and opens
    `file`/`untitled` documents through `_workbench.open` (falling back to
    `vscode.open` with the view column as arg 2); `WindowShowTextDocument`
    normalizes `[uri, options]`/object payloads (`position` -> 1-based
    `viewColumn`, `-2` = `Beside`, active = `null`), forwards
    `preserveFocus`/`selection`/`pinned`, calls `_workbench.open` and replies
    `{ editorId, uri, viewColumn, preserveFocus }`; message actions keep their
    offered order and resolve the clicked title or `null`; `InstallDebug`
    removes breakpoints by preserved id, then URI + 1-based line + 0-based
    column (function name/condition, data id/label); TreeView `PendingAttach`
    retries until the view resolves; task completion (`sky://task/completed`)
    is relayed to the `cel:task:completed` DOM event and is not correlated with
    workbench task instances (workbench `ITaskService` start/end is not
    reported to Mountain; see `InstallTasksAndDecorations` Limits); inline
    completions forward the whole annotated reply; SCM applies input-box edits
    through `applyEdits`; and test ranges use the exposed `Range` service.
    Bridge depth:
    `InstallNotebooks` consumes
    `sky://notebook/kernel-registered|updated|removed|affinity`, mirrors each
    Mountain kernel, registers it with `INotebookKernelService`, applies
    affinity, forwards selection to
    `ExtHostNotebookKernels$acceptNotebookAssociation` and executes/cancels
    through `ExtHostNotebookKernels$executeCells`/`$cancelCells`; workbench
    notebook model listeners forward cell edits (kinds 1/2/5/7/10/12/13, kind 11
    as `newMetadata`) to `ExtHostNotebookDocuments$acceptModelChanged`;
    `InstallComments` caches `ExtHostComments$provideCommentingRanges` per
    controller/document and handles notebook-cell comments;
    `InstallSimpleRelays` maps dialog options (`title`,
    `defaultUri`/`defaultPath`, `filters`/`filterList`, `properties`, labels)
    onto `IFileDialogService` with the native fallback and renders modal
    notifications through `Dialog.prompt`. Mountain counterparts: kernel
    DTO/affinity state in `MainThreadNotebooks`,
    `ResolveLanguage`/`ResolveUriScheme` in `EnvironmentProvider` and
    `InitData`, `SendDefaultProfileAtInit`/`land.default` in `TerminalProvider`,
    tunnel-resolved `UriComponents` replies for `asExternalUri`, unknown-handle
    refusals in SCM, and Linux `notify-send` in `NativeHost::HostMisc`.

- **Generated Channel Inventory.**

    `Source/Function/Generated/SkyChannels.ts` is written by
    `Maintain Codegen Sync` and mirrors every `Mountain.emit("sky://...")` call
    site. It holds a `SkyChannelName` union of 182 entries, including the nine
    `sky://notebook/*` rows - `opened`, `closed`, `cell-status-bar`,
    `document-changed`, `editor-properties-changed` plus the four kernel rows
    `kernel-registered`, `kernel-updated`, `kernel-removed` and
    `kernel-affinity` - emitted by Mountain's `MainThreadNotebooks` (`opened`
    also by `NotebookProvider`) and the `sky://editor/tab-close` /
    `tab-group-close` rows, each marked with whether Sky has a listener
    installed. It is autogenerated - never edited by hand. Chat and
    language-model state is intentionally not in the catalog: Sky has no chat or
    language-model bridge (`InstallChat`/`InstallLanguageModels` do not exist),
    so no `sky://chat/*` or `sky://languageModel/*` channel exists; the
    workbench chat/LM services read their own state and the extension-host
    callbacks go through Cocoon reverse routes. `sky://aiSettingsSearch/*` is
    the one language-model family with a live Sky listener (`InstallSearch`).
    The extractor resolves an `Emit*` helper whose channel is argument 1
    (`EmitSky(handle, channel, payload)`, `EmitEvent(handle, channel, payload)`)
    and a `LogSkyEmit` channel bound by destructuring a tuple-returning helper
    in the same module (`let (Channel, Payload) = AlreadyOpenEvent(uri)`), so
    those rows (`customEditor/saved`, `editor/apply-text-edits`,
    `webview/dispose`, `editor/openDocument`, `command/execute`,
    `window/showTextDocument`) carry their real emitter files without manual
    overrides. `InstallLanguageFeatures.ts` forwards Monaco's `_LastResultId`
    for semantic tokens and `InstallSearch.ts` carries a doc correction.
    Provenance note: `EmittedFrom` is a syntactic scan that skips
    `//! ## Legacy` modules, so the unreachable typed gRPC handler files under
    `Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/` are not listed as
    emitters even though `Vine.proto`'s `CocoonService` exposes only the four
    generic RPCs and no live path calls them. The two dead task channels
    (`sky://task/execute`, `sky://task/terminate`) were removed together with
    their Sky listeners; live task execution emits `sky://task/completed`
    through the shared Track task flow. The two dead terminal channels
    (`sky://terminal/closed`, `sky://terminal/opened`) were removed as well:
    live dispatch routes only `terminal.sendText|show|hide|dispose`, while
    terminal open/close reaches the workbench through the Cocoon reverse
    `$acceptTerminalOpened`/`$acceptTerminalClosed` callbacks. Dynamic `format!`
    channels now narrow to the suffix literals named in their module, and the
    webview find-in-frame rows name their live
    `IPC/WindServiceHandlers/Webview.rs` emitter instead of the dynamic webview
    lifecycle files. The four rows that previously named only legacy helpers
    (`sky://decorations/changed`, `sky://editor/saveAll`, `sky://output/hide`,
    `sky://progress/update`) now name their live callers. The catalog holds 182
    rows. Verification status: these edits are static-only; no build, typecheck
    or test has exercised them.

- **Services Bag, Output Registry and Tree Drag/Drop.**

    `Source/Function/Sky/Bridge/Services.d.ts` declares the full
    `__CEL_SERVICES__` bag and `GetServices` provides the aliases used by bridge
    submodules; the output registry (`OutputChannels`) is wired into the
    workbench output panel. A tree drag/drop controller translates
    `tree.handleDrag` / `tree.handleDrop` / `tree.releaseDragOperation` into the
    workbench tree API.

- **Workbench Lifecycle and Bundled RouteShell.**

    `Source/Workbench/Boot.ts` owns the workbench boot lifecycle (marks,
    services probe and replay ordering), and `RouteShell` exposes the bundled
    page variants (`Bundled/Browser`, `Bundled/Electron`, `Bundled/Sessions`,
    `Bundled/Workbench`) alongside the shell rows.

- **Rest Workbench Bundle Manifest Mode.**

    `Source/Function/RestBundle.ts` reads and validates the
    `land.rest.bundle.v1` manifest named by `LAND_REST_BUNDLE_MANIFEST`
    (`ReadRestBundle` / `ValidateRestBundleManifest`), computes the runtime URLs
    (`RestBundleRuntime`) and verifies/copies every declared file
    (`CopyRestBundle`) into `Target/RestBundle/<variant>/`. When the variable is
    set, `astro.config.ts` switches to manifest mode: `Pack`, `BundledInputs`
    and `BundledActive` are ignored, Vite never walks the Rest module graph, the
    manifest is validated at config load, and the preload walker follows only
    `_astro` chunks. `Source/Workbench/Manifest.astro` renders the Sky overlays
    around the prebuilt Rest entry and imports `manifest.base + manifest.entry`
    at runtime with `@vite-ignore`. The Electron boot order is NLS ->
    TelemetryBridge -> phase-advance -> Wind preload -> Electron Bootstrap ->
    manifest entry -> SkyBridge; browser, sessions and workbench use NLS ->
    TelemetryBridge -> manifest entry. An invalid or missing manifest throws;
    there is no silent fallback to modules mode.

- **Polyfill Layer.**

    `Source/Function/Polyfill/` fills the gaps between a browser/WKWebView and
    Node: `Claim.ts`, `Tauri.ts` (the Tauri accessor), `File/Protocol/Shim.ts`
    (`vscode-file://`, `vscode-userdata://`, `vscode-resource://`,
    `vscode-remote://`, `file://`), `IPC/Renderer/Shim.ts`,
    `Process/Polyfill.ts` and `Telemetry.ts`. `Workbench/Electron/Polyfills.ts`
    is the loader. Silent catches route through
    `globalThis.__LAND_POLYFILL_TELEMETRY__`, installed by `Telemetry.ts`. The
    PostHog bridge is decommissioned and telemetry is dev-only and opt-in, so
    the hook is a no-op unless a dev collector is enabled.

- **Shared Content Security Policy.**

    One builder, `Source/Function/CSP.ts`, owns the directive table
    (`ContentSecurityPolicyConfiguration`, `BuildContentSecurityPolicy`, the
    pre-built `ContentSecurityPolicy`). Each shell page (`Shell/Browser.astro`,
    `Shell/BrowserProxy.astro`, `Shell/Electron.astro`, `Shell/Mountain.astro`)
    and `pages/index.astro` emits its own
    `<meta http-equiv="Content-Security-Policy">` from that single policy.
    `Function/Markup/Base.astro` carries the document skeleton, the
    `_VSCODE_FILE_ROOT` bootstrap and the `__name` helper - not the policy.

- **Deep Wind Integration.**

    Consumes `Wind`'s `Electron` → `Tauri` compatibility layer directly. The
    `Workbench/*/Wind/Preload.ts` preload sets up the `ipcRenderer` bridge and
    `window.vscode` namespace before the `workbench` loads.

- **Build Pipeline.**

    `astro.config.ts` (1,044 lines) sets `outDir: "./Target"`,
    `publicDir: "./Public"`, the dev server on port 9999 with the checked-in
    `dev-server.pem` / `dev-server-key.pem`, and the `@playform/inline` and
    `@playform/compress` integrations (both skipped when `On` is set). The Rest
    tree is resolved through the `@codeeditorland/rest` package - `node_modules`
    links `Element/Rest` - never a sibling `../Rest/Target/...` path, so the
    workspace layout is declared once. Its `astro:build:done` hook copies the
    verified Rest bundle files when `LAND_REST_BUNDLE_MANIFEST` is set and
    injects modulepreload links for Sky's own `_astro` chunks.

- **Static Delivery.**

    `Astro`'s static generation plus selective hydration keeps the JavaScript
    payload small; `publicDir` ships `Favicon/`, `Manifest.json` and
    `product.json`.

---

## Core Architecture Principles 🏗️

| Principle                | Description                                                                                                                                                                                      | Key Components                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| **Compatibility**        | High-fidelity `VS Code` UI rendering to maximize compatibility with extensions and workflows                                                                                                     | `Workbench/*`, `Shell/*`, `@codeeditorland/rest`                       |
| **One Route Manifest**   | Shells are components; `ShellTable` in `RouteShell.ts` maps every shell onto Wind's single Route manifest and `PagesFor`/`Active` select pages from it - no duplicate variant list or env copies | `Shell/RouteShell.ts`, `Shell/Variants.ts`, `pages/[...Variant].astro` |
| **Performance**          | `Astro` static generation and selective hydration minimize JavaScript payload; compressed output                                                                                                 | `Astro` build system, `@playform/compress`, `@playform/inline`         |
| **Integration**          | Seamless connection with `Wind` (compatibility layer) and `Mountain` backend through `Tauri` events and IPC; `SkyBridge` is excluded from CI for now (source retained)                           | `SkyBridge`, `Function/Polyfill/*`, `Tauri` event listeners            |
| **Maintainability**      | UI state driven by `Wind` services for predictable data flow; clear boundary between rendering and logic                                                                                         | Service consumption pattern, event-driven updates                      |
| **Generated Over Typed** | Channel names come from `SkyEvent` (Wind) and the channel inventory is generated; no parallel hand-maintained string table                                                                       | `SkyChannels.ts`, `SkyEvent`, `Bridge.ts`                              |
| **Policy Per Page**      | Every shell page owns its CSP; the shared layout owns the skeleton and bootstrap, never the policy                                                                                               | `Shell/*.astro`, `pages/index.astro`, `Function/Markup/Base.astro`     |

---

## System Architecture 🗺️

```mermaid
graph LR
    classDef sky      fill:#9cf,stroke:#2471a3,stroke-width:2px,color:#001040;
    classDef wind     fill:#ffe,stroke:#d4ac0d,stroke-width:2px,color:#3d3000;
    classDef tauri    fill:#fde,stroke:#c0392b,stroke-width:2px,color:#4a0010;
    classDef mountain fill:#f0d0ff,stroke:#9b59b6,stroke-width:2px,color:#2c0050;
    classDef external fill:#ebebeb,stroke:#888,stroke-dasharray:5 5,color:#333;
    classDef bridge   fill:#e8ffe8,stroke:#27ae60,stroke-width:1px,color:#0a3a0a;
    classDef poly     fill:#fff3c0,stroke:#f39c12,stroke-width:1px,color:#5a3e00;

    subgraph SKY["Sky - Astro UI Layer (Tauri WebView)"]
        direction TB
        subgraph PAGES["pages/ - Route Entry Points"]
            IndexPage["index.astro - env-driven workbench layout"]:::sky
            VariantPage["[...Variant].astro - one page per Variant"]:::sky
            IsolationPage["Isolation.astro - Tauri isolation hook"]:::sky
        end
        subgraph SHELLS["Shell/ - Variant Shells"]
            BrowserShell["Browser / BrowserProxy"]:::sky
            ElectronShell["Electron + WKWebView polyfills"]:::sky
            MountainShell["Mountain + Mountain/WebviewHost"]:::sky
            NodeShell["Node - workbench template"]:::sky
            BundledShells["Bundled/ - Browser, Electron, Sessions, Workbench"]:::sky
        end
        subgraph WORKBENCH["Workbench/ - Component Implementations"]
            ElectronWB["Electron/ - Layout, Bootstrap, Polyfills, OTEL, Traceparent"]:::sky
            BrowserProxyWB["BrowserProxy/ - Layout, Workbench, Services/Proxy, Wind/Preload"]:::sky
            MountainWB["Mountain.astro - phase advance"]:::sky
            BundledWB["Bundled/ - pre-compiled entries"]:::sky
        end
        subgraph FUNC["Function/"]
            SkyBridge["Sky/Bridge.ts - 182 sky:// channels"]:::bridge
            Polyfills["Polyfill/ - Claim, Tauri, File, IPC, Process, Telemetry"]:::poly
            Channels["Generated/SkyChannels.ts"]:::bridge
            Markup["Markup/Base.astro + Meta.astro"]:::sky
        end
    end

    subgraph WIND["Wind - Service Layer (same WebView)"]
        WindPreload["Preload.ts - ipcRenderer shim + window.vscode"]:::wind
        WindServices["Service/ - TauriMainProcessService + Mist transport"]:::wind
        SkyEvent["Target/IPC/SkyEvent.js"]:::wind
    end

    subgraph BACKEND["Tauri Shell + Mountain"]
        TauriAPI["Tauri Window API + Events"]:::tauri
        MountainCore["Mountain - Rust Core"]:::mountain
    end

    subgraph REST["@codeeditorland/rest"]
        VSCodeUI["VS Code workbench tree + extensions"]:::external
    end

    IndexPage --> WORKBENCH
    VariantPage --> SHELLS
    SHELLS --> WORKBENCH
    WORKBENCH --> WindPreload
    WindPreload --> WindServices
    WORKBENCH -- loads --> VSCodeUI
    WORKBENCH --> SkyBridge
    SkyBridge -- tauri listen sky:// --> TauriAPI
    SkyBridge --> SkyEvent
    Channels --> SkyBridge
    Polyfills --> WORKBENCH
    WindServices -- tauri::invoke --> TauriAPI
    TauriAPI -- commands + events --> MountainCore
    MountainCore -- sky:// emit --> TauriAPI
```

**Connection paths:**

| Path                                  | Protocol                            | Use Case                                                             |
| ------------------------------------- | ----------------------------------- | -------------------------------------------------------------------- |
| `Sky` → `Mountain` via `SkyBridge`    | `Tauri` `sky://` events + `invoke`  | Command dispatch, UI state sync, notifications                       |
| `Sky` → `@codeeditorland/rest`        | Package-resolved static tree        | Load the `VS Code` workbench tree and extensions                     |
| `Sky` → `Wind`                        | Package dependency + direct calls   | Consume the `Electron`→`Tauri` compatibility layer and route catalog |
| `Sky` → `Wind/Target/IPC/SkyEvent.js` | TypeScript import                   | Channel names - the TS mirror of `Common/IPC/SkyEvent.rs`            |
| `Wind` → `Mountain`                   | `Tauri` `invoke`                    | IPC command invocation                                               |
| `Mountain` → `Sky`                    | `Tauri` emit `sky://`               | Backend-to-frontend events (182 generated channels)                  |
| `workbench` → `SkyBridge`             | `window.__celBridge` object         | Forward workbench requests to Mountain                               |
| `Node` shell → Rest server            | `Placement` row applied by Maintain | `out/vs/code/browser/workbench/workbench.html`                       |

---

## Key Components 🧩

| Component              | Path                                                                                                                                                   | Description                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| index.astro            | `Source/pages/index.astro`                                                                                                                             | The app's own entry: selects a workbench layout from `Variant` or the four boolean flags, emits its own CSP                                                                                                                                                                                                                                                                          |
| Variant route          | `Source/pages/[...Variant].astro`                                                                                                                      | The only route that turns shells into pages; `getStaticPaths` emits the selected variant (and bundled shells when `Boot=true`)                                                                                                                                                                                                                                                       |
| Isolation              | `Source/pages/Isolation.astro`                                                                                                                         | Tauri isolation hook                                                                                                                                                                                                                                                                                                                                                                 |
| Variants               | `Source/Shell/Variants.ts`                                                                                                                             | The variant list, `Active()` resolution (`Variant`, then `Mountain`/`Electron`/`BrowserProxy`, default `Browser`)                                                                                                                                                                                                                                                                    |
| Shells                 | `Source/Shell/*.astro`                                                                                                                                 | Browser, BrowserProxy, Electron, Mountain, Node, Bundled/{Browser,Electron,Sessions,Workbench}, Mountain/WebviewHost                                                                                                                                                                                                                                                                 |
| Node Shell Declaration | `Source/Shell/Node.ts`                                                                                                                                 | `NodeShell`: `BaseSlot`, `Entry`, `Placement`, six `Slots`, `Style`, `TemplateFile` - read by the page and by Rest's placement                                                                                                                                                                                                                                                       |
| SkyBridge              | `Source/Function/Sky/Bridge.ts`                                                                                                                        | 2,039-line event router subscribing to `sky://` events from Mountain and routing them into the workbench                                                                                                                                                                                                                                                                             |
| SkyBridge Submodules   | `Source/Function/Sky/Bridge/`                                                                                                                          | Per-concern installers: boot marks, commands, comments, dead channels, debug, diagnostics, editor/output, fan-out, inline completions, language features, progress/terminal/workspace, SCM, search, simple relays, statusbar, tasks/decorations, tests, tree view, UI requests, webview, plus `Notification`, `OutputChannels`, `ProbeServices`, `Progress`, `Relay`, `ReplayEvents` |
| Generated Channels     | `Source/Function/Generated/SkyChannels.ts`                                                                                                             | Autogenerated `SkyChannelName` union: 182 `sky://` entries with listener coverage                                                                                                                                                                                                                                                                                                    |
| Polyfills              | `Source/Function/Polyfill/`                                                                                                                            | `Claim.ts`, `Tauri.ts`, `Telemetry.ts`, `File/Protocol/Shim.ts`, `IPC/Renderer/Shim.ts`, `Process/Polyfill.ts`                                                                                                                                                                                                                                                                       |
| Electron Workbench     | `Source/Workbench/Electron/`                                                                                                                           | A3 variant: `Layout.astro`, `Bootstrap.ts`, `Polyfills.ts`, `Workbench.ts`, `OTELBridge.ts`, `Traceparent/`, `Wind/Preload.ts` (PostHog is decommissioned)                                                                                                                                                                                                                           |
| BrowserProxy Workbench | `Source/Workbench/BrowserProxy/`                                                                                                                       | A1 variant: `Layout.astro`, `Workbench.ts`, `Services/Proxy.ts`, `Wind/Preload.ts`                                                                                                                                                                                                                                                                                                   |
| Mountain Workbench     | `Source/Workbench/Mountain.astro`                                                                                                                      | A2 variant: `NLS`, `TelemetryBridge` and phase advance before the workbench import                                                                                                                                                                                                                                                                                                   |
| Manifest Workbench     | `Source/Workbench/Manifest.astro`                                                                                                                      | Manifest-mode shell: renders NLS/telemetry/phase/preload/bootstrap/SkyBridge overlays around `manifest.base + manifest.entry`; requires `LAND_REST_BUNDLE_MANIFEST`                                                                                                                                                                                                                  |
| Bundled Workbench      | `Source/Workbench/Bundled/`                                                                                                                            | Pre-compiled entries: Browser, Electron, Sessions, Workbench                                                                                                                                                                                                                                                                                                                         |
| Rest Bundle            | `Source/Function/RestBundle.ts`                                                                                                                        | Build-time reader/validator for `land.rest.bundle.v1`: `ReadRestBundle`, `ValidateRestBundleManifest`, `RestBundleRuntime`, `CopyRestBundle`                                                                                                                                                                                                                                         |
| Base Layout            | `Source/Function/Markup/Base.astro`                                                                                                                    | Document skeleton, manifest link, `_VSCODE_FILE_ROOT`, `__name` helper, `Meta`/`Meta` slot                                                                                                                                                                                                                                                                                           |
| Meta                   | `Source/Function/Meta.astro`                                                                                                                           | Meta tag component                                                                                                                                                                                                                                                                                                                                                                   |
| Shared                 | `Source/Function/Shared.ts`                                                                                                                            | Cache busting and the `On` debug toggle                                                                                                                                                                                                                                                                                                                                              |
| Debug                  | `Source/Function/Debug.ts`                                                                                                                             | `External`, `Host`, `Link`, `On` build context helpers                                                                                                                                                                                                                                                                                                                               |
| Build Script           | `Source/Function/BuildWithMemory.js`                                                                                                                   | Node wrapper that raises the heap limit for the copy/build step                                                                                                                                                                                                                                                                                                                      |
| astro.config.ts        | `astro.config.ts`                                                                                                                                      | 1,044-line `Astro` + `Vite` configuration: `outDir`, `publicDir`, port 9999, Inline/Compress, Rest resolution, manifest mode, `astro:build:done` bundle copy/modulepreload                                                                                                                                                                                                           |
| Smoke Test             | `Source/Function/SmokeTest/`                                                                                                                           | Smoke test utilities                                                                                                                                                                                                                                                                                                                                                                 |
| Tests                  | `Test/BuildOpenArg.test.ts`, `Test/GeneratedSurface.test.ts`, `Test/ContentSecurityPolicy.test.ts`, `Test/Boundary.test.ts`, `Test/RouteShell.test.ts` | `vitest` suite pinning `BuildOpenArg` URI normalisation across Sky → Cocoon → extension, generated surface registry/override defaults, CSP, the product-plane boundary and the `RouteShell` route → shell → page selection                                                                                                                                                           |
| env.d.ts               | `Source/env.d.ts`                                                                                                                                      | `TypeScript` environment declarations                                                                                                                                                                                                                                                                                                                                                |
| Template               | `Template.rs`                                                                                                                                          | The Element index card (`Land/Element/README.md`) composed with Topcoat's `view!`                                                                                                                                                                                                                                                                                                    |

```mermaid
graph TB
    PAGES["pages/<br/>index / [...Variant] / Isolation"] --> SHELLS["Shell/<br/>Browser / BrowserProxy / Electron<br/>Mountain / Node / Bundled / WebviewHost"]
    SHELLS --> WB["Workbench/<br/>Electron / BrowserProxy<br/>Mountain / Bundled"]
    WB --> FUNC["Function/<br/>Sky/Bridge.ts + Bridge/<br/>Polyfill/ / Generated/ / Markup/"]
    FUNC --> CFG["astro.config.ts<br/>Astro + Vite"]
```

---

## Project Structure 🗺️

```text
Sky/
├── Source/
│   ├── pages/
│   │   ├── index.astro             # App entry: env-driven workbench layout
│   │   ├── [...Variant].astro      # One page per variant (getStaticPaths)
│   │   └── Isolation.astro         # Tauri isolation hook
│   ├── Shell/
│   │   ├── Variants.ts             # The variant list + Active() resolution
│   │   ├── Browser.astro           # Browser shell (A1)
│   │   ├── BrowserProxy.astro      # Browser + services proxy
│   │   ├── Electron.astro          # Electron + WKWebView polyfills (A3)
│   │   ├── Mountain.astro          # Mountain providers (A2)
│   │   ├── Mountain/
│   │   │   └── WebviewHost.astro   # Shell for extension webview windows
│   │   ├── Node.astro              # Node-served workbench template page
│   │   ├── Node.ts                 # NodeShell declaration (slots, placement)
│   │   └── Bundled/
│   │       ├── Browser.astro
│   │       ├── Electron.astro
│   │       ├── Sessions.astro
│   │       └── Workbench.astro
│   ├── Workbench/
│   │   ├── Browser.astro           # Minimal browser workbench loader
│   │   ├── BrowserTest.astro       # Test entry with smoke test driver
│   │   ├── Default.astro           # DEPRECATED entry point
│   │   ├── Mountain.astro          # A2 workbench with phase advance
│   │   ├── Manifest.astro          # Manifest-mode shell around the prebuilt Rest bundle
│   │   ├── NLS.astro               # NLS configuration script
│   │   ├── TelemetryBridge.astro   # Dev-only opt-in telemetry script (PostHog decommissioned)
│   │   ├── BrowserProxy/
│   │   │   ├── Layout.astro
│   │   │   ├── Workbench.ts
│   │   │   ├── Services/Proxy.ts
│   │   │   └── Wind/Preload.ts
│   │   ├── Electron/
│   │   │   ├── Layout.astro
│   │   │   ├── Bootstrap.ts
│   │   │   ├── Polyfills.ts        # WKWebView polyfill loader
│   │   │   ├── Workbench.ts
│   │   │   ├── OTELBridge.ts
│   │   │   ├── Traceparent/
│   │   │   ├── Wind/Preload.ts
│   │   │   └── WorkerBundleImports.astro
│   │   └── Bundled/
│   │       ├── Browser/            # Bundled browser variant
│   │       ├── Electron/           # Bundled electron variant
│   │       ├── Sessions/           # Bundled sessions variant
│   │       └── Workbench/          # Bundled workbench variant
│   ├── Function/
│   │   ├── Sky/Bridge.ts           # SkyBridge event router (2,039 lines)
│   │   ├── Sky/Bridge/             # Per-concern router submodules
│   │   ├── RestBundle.ts           # Rest bundle manifest reader/validator/copy
│   │   ├── Generated/SkyChannels.ts # 182 sky:// channels (generated)
│   │   ├── Polyfill/               # Claim, Tauri, Telemetry, File/Protocol,
│   │   │                           #   IPC/Renderer, Process
│   │   ├── Markup/Base.astro       # Document skeleton + bootstrap
│   │   ├── Meta.astro
│   │   ├── Shared.ts
│   │   ├── Debug.ts
│   │   ├── BuildWithMemory.js
│   │   └── SmokeTest/
│   └── env.d.ts                    # TypeScript environment declarations
├── Public/                         # Favicon/, Manifest.json, product.json
├── Target/                         # Build output (outDir)
├── Model/                          # Changes.md, Commands.md
├── Test/
│   ├── BuildOpenArg.test.ts        # vitest suite
│   └── GeneratedSurface.test.ts    # generated surface registry/override defaults
├── Documentation/
│   └── GitHub/                     # Architecture.md, DeepDive.md, README.md
├── astro.config.ts                 # Astro + Vite configuration (1,044 lines)
├── vitest.config.ts
├── tsconfig.json
├── tsconfig.check.json             # tsc --noEmit project used by type-check
├── jsconfig.json
├── package.json
├── Template.rs                     # Element index card
└── README.md
```

---

## In the Land Project 🔌

`Sky` is the UI layer that renders inside the `Tauri` WebView, consuming
`Wind`'s `Electron` → `Tauri` compatibility layer. It connects the user
interface to the `Mountain` backend through `Tauri`'s IPC and event system.

| Role                   | Description                                                                                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Depends on**         | `Wind` (`Electron`→`Tauri` compatibility layer and route catalog), `@codeeditorland/rest` (workbench tree), `@codeeditorland/common`, `@codeeditorland/worker`, `Mountain` (backend via `Tauri` IPC) |
| **Consumed by**        | End users (the editor UI); `Mountain` bundles `Sky/Target` into the app resources                                                                                                                    |
| **Protocol**           | `Tauri` IPC (`invoke` + `listen`), `sky://` `Tauri` events                                                                                                                                           |
| **Correlated Element** | `Cocoon` (vanilla `VS Code` extension host hosted from `Rest`, single-process)                                                                                                                       |

`Sky` communicates with `Mountain` via `SkyBridge`'s `sky://` `Tauri` event
channels and `Wind`'s `invoke` IPC. It loads the `VS Code` workbench tree from
`@codeeditorland/rest` and mounts it in the DOM, with
environment-variable-driven variant selection at build time.

```mermaid
sequenceDiagram
    participant SKY as Sky UI
    participant WIND as Wind services
    participant TAURI as Tauri IPC
    participant MTN as Mountain backend
    SKY->>WIND: Consume Wind compatibility layer
    WIND->>TAURI: invoke command
    TAURI->>MTN: Rust command handler
    MTN-->>TAURI: Result / sky:// event
    TAURI-->>SKY: SkyBridge relay
    alt Event is a sky:// channel
        SKY->>SKY: Dispatch to workbench handler
    else Direct state update
        SKY->>SKY: Re-render component
    end
```

### Integration 🔗

| Consumer        | How Sky Is Used                                                                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Mountain** ⛰️ | Bundles `Sky/Target/{index.html,_astro,Favicon,Isolation,Manifest.json,product.json}` into the app resources; hosts the WebView                                        |
| **Wind** 🍃     | Provides the `Electron`→`Tauri` compatibility layer Sky consumes, the route catalog, and the `SkyEvent` table (`Target/IPC/SkyEvent.js`)                               |
| **Rest** 🌊     | Publishes the `Target/Microsoft/VSCode` workbench tree Sky resolves through the `@codeeditorland/rest` package                                                         |
| **Cocoon** 🦋   | The correlated frontend element; receives `Sky` → `Cocoon` requests via the workbench and `BuildOpenArg` URI normalisation                                             |
| **Worker**      | Ships `Worker.js` into `Static/Application/` for workbench worker contexts                                                                                             |
| **Maintain**    | `prepublishOnly` runs `Maintain Pages --Variant` and supplies the `LAND_REST_BUNDLE_*` handoff; `astro:build:done` copies the manifest's bundle files in manifest mode |
| **Tauri**       | Provides the window, `invoke`, `listen` and `sky://` event transport                                                                                                   |

### Channel Authority 🧭

`sky://` is the only channel vocabulary, and it is owned upstream:

- `Source/Function/Generated/SkyChannels.ts` - autogenerated by
  `Maintain Codegen Sync`; the `SkyChannelName` union holds 182 entries, each
  marked with whether Sky has a listener.
- `SkyEvent` - imported from `@codeeditorland/wind/Target/IPC/SkyEvent.js`, the
  TS mirror of `Common/IPC/SkyEvent.rs`, so a rename on the Rust side fails the
  type-check instead of silently unmarshalling nothing.
- `SkyBridge` - the single subscriber; submodules own one concern each and never
  introduce a literal channel string of their own.

### The Polyfill Rule 📏

Anything the browser or WKWebView does not provide is filled in
`Source/Function/Polyfill/`, one file per capability, and loaded by
`Workbench/Electron/Polyfills.ts`. A polyfill never imports a telemetry client:
it routes a silently-caught failure to `globalThis.__LAND_POLYFILL_TELEMETRY__`
(installed by `Telemetry.ts`). PostHog is decommissioned and telemetry is
dev-only and opt-in, so before a dev collector is enabled the hook is a no-op
and a polyfill that fires during bootstrap does not crash the page.

---

## Getting Started 🚀

### Prerequisites 📦

- `Node.js` 22 or later
- `pnpm` (workspace-aware: `node_modules/@codeeditorland/rest` links
  `Element/Rest`)
- `Tauri` development environment (for full WebView integration)
- A built `Maintain` binary for `prepublishOnly` (`Maintain Pages`) and the
  `astro:build:done` `Place` hook

### Install 📦

`Sky` is a private workspace package (`"private": true`,
`publishConfig.access: "restricted"`): it is installed from the `Land`
workspace, not from a registry.

```bash
cd Element/Sky
pnpm install
```

### Build 📦

```bash
# Dev server on port 9999 with the checked-in dev-server certificate
Variant=Mountain pnpm run Run

# Production pages through Maintain (scripts/prepublishOnly)
Variant=Mountain pnpm run prepublishOnly
```

### Variants 🧭

Select the shell with `Variant` (the four boolean flags remain the mechanism the
pages already had, so nothing that sets them breaks):

```bash
# A2: Mountain workbench (RECOMMENDED)
Variant=Mountain pnpm run Run

# A3: Electron workbench
Variant=Electron pnpm run Run

# A1: Browser Proxy workbench
Variant=BrowserProxy pnpm run Run

# A1: Bare browser workbench
Variant=Browser pnpm run Run

# Node-served product shell
Variant=Node pnpm run Run

# Bundled mode (pre-compiled variants; Boot=true emits the bundled routes)
Bundle=true Pack="electron browser" pnpm run Run
```

Or import a shell component directly:

```astro
---
import MountainShell from "../Shell/Mountain.astro";
---

<html>
	<body>
		<MountainShell />
	</body>
</html>
```

```mermaid
flowchart TD
    CMD["Variant=... pnpm run Run"] --> M["Variant=Mountain<br/>A2 recommended"]
    CMD --> E["Variant=Electron<br/>A3"]
    CMD --> B["Variant=BrowserProxy<br/>A1"]
    CMD --> BB["Variant=Browser<br/>A1 bare"]
    CMD --> N["Variant=Node<br/>workbench template"]
    CMD --> BU["Boot=true<br/>Bundled/* routes"]
```

### Test 🧪

```bash
# vitest --run over Test/**/*.test.ts
pnpm test

# tsc --noEmit over Source/ using tsconfig.check.json
pnpm run type-check
```

### Key Dependencies 🧩

| Package                  | Version  | Purpose                                                                     |
| ------------------------ | -------- | --------------------------------------------------------------------------- |
| `astro`                  | `7.5.2`  | UI framework                                                                |
| `vite`                   | `8.4.4`  | Module bundler                                                              |
| `typescript`             | `7.0.2`  | Type checking                                                               |
| `@codeeditorland/wind`   | `0.0.1`  | `Wind` `Electron`→`Tauri` compatibility layer, route catalog and `SkyEvent` |
| `@codeeditorland/rest`   | `0.0.1`  | `Rest` `VS Code` workbench tree                                             |
| `@codeeditorland/common` | `0.0.6`  | Shared IPC type definitions                                                 |
| `@codeeditorland/worker` | `0.0.1`  | `Worker` web worker implementations                                         |
| `@playform/build`        | `0.3.6`  | Build pipeline integration                                                  |
| `@playform/compress`     | `0.2.6`  | Post-build HTML/CSS/JS compression                                          |
| `@playform/inline`       | `0.1.4`  | Inline critical assets                                                      |
| `@astrojs/compiler-rs`   | `0.6.0`  | Rust Astro compiler (dev)                                                   |
| `@astrojs/ts-plugin`     | `1.11.1` | Astro TypeScript plugin (dev)                                               |

---

## Security 🔒

`Sky` enforces security at multiple layers:

| Layer                       | Mechanism                                                                                                                                                  |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Content Security Policy** | `Source/Function/CSP.ts` owns the one directive table; each shell page and `pages/index.astro` emits `<meta http-equiv="Content-Security-Policy">` from it |
| **Protocol Boundary**       | `sky://` event channels segregate UI and backend communication; no direct DOM access from Rust                                                             |
| **WKWebView Sandbox**       | macOS WebView process isolation with no filesystem or network access beyond `Tauri` grants                                                                 |
| **Dependency Integrity**    | All packages pinned by version and `pnpm-lock.yaml`; the package is private with `publishConfig.access: "restricted"` and `provenance: true`               |
| **Astro Build**             | Static generation eliminates the server-side rendering attack surface; the Node shell is served by Rest, not by Sky                                        |
| **Tauri CSP**               | `Mountain`'s `tauri.conf.json` carries a matching WebView CSP as defence in depth                                                                          |

---

## Compatibility 🔌

`Sky` is designed to be compatible with:

| Target                 | Integration                                                                                                                             |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Wind**               | Consumes the `Electron`→`Tauri` compatibility layer within the same `Tauri` WebView; the route catalog resolves through this dependency |
| **Mountain**           | Connects via `SkyBridge` `sky://` `Tauri` events and `invoke` IPC                                                                       |
| **Cocoon**             | Shares the `Tauri` WebView; correlated frontend element for extension hosting                                                           |
| **Rest**               | Loads the `VS Code` workbench tree from the `@codeeditorland/rest` package                                                              |
| **Worker**             | Integrates service worker for caching, offline support, and dynamic CSS loading                                                         |
| **VS Code Extensions** | Renders extension-contributed UI (webviews, status bar items, tree views) with native fidelity                                          |
| **Tauri v2**           | Built against `Tauri` v2 API for window management and IPC                                                                              |
| **Node / Rest server** | `Shell/Node.astro` renders the workbench template Rest places at `out/vs/code/browser/workbench/workbench.html`                         |

---

## API Reference 📖

- [SkyBridge Event Channels](https://github.com/CodeEditorLand/Sky/tree/Current/Source/Function/Sky/Bridge.ts) -
  routing for the 182 `sky://` channels, with per-concern submodules in
  `Bridge/`
- [Generated Channels](https://github.com/CodeEditorLand/Sky/tree/Current/Source/Function/Generated/SkyChannels.ts) -
  the generated `SkyChannelName` union and listener coverage
- [Shell Variants](https://github.com/CodeEditorLand/Sky/tree/Current/Source/Shell/Variants.ts) -
  the variant list and `Active()` resolution
- [Page Routes](https://github.com/CodeEditorLand/Sky/tree/Current/Source/pages/) -
  `index.astro`, `[...Variant].astro` and `Isolation.astro`
- [Workbench Implementations](https://github.com/CodeEditorLand/Sky/tree/Current/Source/Workbench/) -
  layout, bootstrap, polyfills and workbench loaders
- [Security Policy](https://github.com/CodeEditorLand/Sky/security/policy) -
  reporting security vulnerabilities for `Sky`

---

## Related Documentation 📖

- [Architecture](https://github.com/CodeEditorLand/Sky/tree/Current/Documentation/GitHub/Architecture.md) -
  internal module structure
- [Deep Dive](https://github.com/CodeEditorLand/Sky/tree/Current/Documentation/GitHub/DeepDive.md) -
  in-depth technical details
- [Land Documentation](https://github.com/CodeEditorLand/Land/tree/Current/Documentation/GitHub/README.md) -
  Complete documentation index
- [Why Tauri](https://Editor.Land/Doc/why-tauri) - Design rationale for Tauri
- [Wind](https://github.com/CodeEditorLand/Wind) - `Electron`→`Tauri`
  compatibility layer and route catalog that `Sky` consumes
- [Cocoon](https://github.com/CodeEditorLand/Cocoon) - Extension host sidecar
  (correlated frontend element)
- [Worker](https://github.com/CodeEditorLand/Worker) - Service worker for
  caching and offline support
- [Mountain](https://github.com/CodeEditorLand/Mountain) - Native desktop shell
  and backend

---

## License ⚖️

This project is released into the public domain under the **Creative Commons CC0
Universal** license. You are free to use, modify, distribute, and build upon
this work for any purpose, without any restrictions. For the full legal text,
see the [`LICENSE`](https://github.com/CodeEditorLand/Sky/tree/Current/LICENSE)
file.

---

## Changelog 📜

Stay updated with our progress! See
[`CHANGELOG.md`](https://github.com/CodeEditorLand/Sky/tree/Current/CHANGELOG.md)
for a history of changes.

---

## Funding & Acknowledgements 🙏🏻

**Land** 🏞️ is proud to be an open-source endeavor. Our journey is significantly
supported by the organizations and projects that believe in the future of
open-source software.

This project is funded through
[NGI0 Commons Fund](https://NLnet.NL/commonsfund), a fund established by
[NLnet](https://NLnet.NL) with financial support from the European Commission's
[Next Generation Internet](https://ngi.eu) program. Learn more at the
[NLnet project page](https://NLnet.NL/project/Land).

<table>
	<thead>
		<tr>
			<th align="left">
				<strong>
					Land
				</strong>
			</th>
			<th align="left">
				<strong>
					PlayForm
				</strong>
			</th>
			<th align="left">
				<strong>
					NLnet
				</strong>
			</th>
			<th align="left">
				<strong>
					NGI0 Commons Fund
				</strong>
			</th>
		</tr>
	</thead>
	<tbody>
		<tr>
			<td align="left" valign="middle">
				<a href="https://editor.land">
					<img width="60" src="https://raw.githubusercontent.com/CodeEditorLand/Asset/refs/heads/Current/Logo/Land.svg" alt="Land" />
				</a>
			</td>
			<td align="left" valign="middle">
				<a href="https://PlayForm.Cloud">
					<img width="76" src="https://raw.githubusercontent.com/PlayForm/Asset/refs/heads/Current/Logo/PlayForm.svg" alt="PlayForm" />
				</a>
			</td>
			<td align="left" valign="middle">
				<a href="https://NLnet.NL">
					<img width="240" src="https://NLnet.NL/logo/banner.svg" alt="NLnet" />
				</a>
			</td>
			<td align="left" valign="middle">
				<a href="https://NLnet.NL/commonsfund">
					<img width="240" src="https://NLnet.NL/image/logos/NGI0CommonsFund_tag_black_mono.svg" alt="NGI0 Commons Fund" />
				</a>
			</td>
		</tr>
	</tbody>
</table>

---

**Project Maintainers**: Source Open
([Source/Open@editor.land](mailto:Source/Open@editor.land)) |
[GitHub Repository](https://github.com/CodeEditorLand/Sky) |
[Report an Issue](https://github.com/CodeEditorLand/Sky/issues) |
[Security Policy](https://github.com/CodeEditorLand/Sky/security/policy)
