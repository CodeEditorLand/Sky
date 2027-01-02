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

# [**Sky**][Sky] 🌌

[`Sky`][Sky] 🌌 is the `Astro`-based UI component layer for [`Land`][Land] 🏞️.

**Plane / Owner** - Product plane, owner [`Sky`][Sky] 🌌: consumes
observed/classified `RouteState` rows and generated contracts; never reads
`Research/Keys`, driver crates or `Research/` artifacts; boundary audited by
`Boundary` (`MaintainBoundary` / `ElementBoundary` gates).

> **[`Sky`][Sky] 🌌 renders `VS Code`'s core `workbench` inside a `Tauri`
> WebView, surrounded by `Astro` pages and a bi-directional event bridge to
> [`Mountain`][Mountain] ⛰️. Every shell - Browser, BrowserProxy, Electron,
> [`Mountain`][Mountain] ⛰️, Node, the bundled variants and
> `Mountain/WebviewHost` - loads the same workbench tree from
> `@codeeditorland/rest`.**

_"[`Wind`][Wind] 🍃 is the renderer `Electron` → `Tauri` compatibility layer;
state flows from [`Mountain`][Mountain] ⛰️ through [`Wind`][Wind] 🍃 into the
DOM, not the other way around."_

[![License: CC0-1.0](https://img.shields.io/badge/License-CC0_1.0-lightgrey.svg)](https://github.com/CodeEditorLand/Sky/tree/Current/LICENSE)
[![Astro Version](https://img.shields.io/badge/Astro-7.x-blue.svg)](https://www.npmjs.com/package/astro)
[![Vite Version](https://img.shields.io/badge/Vite-8.x-blueviolet.svg)](https://www.npmjs.com/package/vite)
[![TypeScript Version](https://img.shields.io/badge/TypeScript-7.x-blue.svg)](https://www.npmjs.com/package/typescript)

**[Architecture](https://github.com/CodeEditorLand/Sky/tree/Current/Documentation/GitHub/Architecture.md)** 🗺️

---

## Table of Contents 📑

1. [Overview](#overview)
2. [Key Features](#key-features)
3. [Core Architecture Principles](#core-architecture-principles)
4. [System Architecture](#system-architecture)
5. [Key Components](#key-components)
6. [Project Structure](#project-structure)
7. [In the Land Project](#in-the-land-project)
8. [Getting Started](#getting-started)
9. [Security](#security)
10. [Compatibility](#compatibility)
11. [API Reference](#api-reference)
12. [Related Documentation](#related-documentation)
13. [License](#license)
14. [Changelog](#changelog)
15. [Funding & Acknowledgements](#funding--acknowledgements)

---

## Overview 📋

[`Sky`][Sky] 🌌 is the declarative **UI component layer** of the
[`Land`][Land] 🏞️ Code Editor. Built with the `Astro` framework, [`Sky`][Sky] 🌌
renders the editor interface inside the `Tauri` WebView alongside
[`Wind`][Wind] 🍃. The editor interface comprises:

- Editor
- Side bar
- Activity bar
- Status bar
- Panels

[`Sky`][Sky] 🌌 operates within the `Tauri` WebView and consumes state and
services from the [`Wind`][Wind] 🍃 service layer to display and manage the
editor's visual presentation.

[`Sky`][Sky] 🌌 loads `VS Code`'s core `workbench` from `@codeeditorland/rest`
and surrounds it with `Astro` pages, a `Tauri` event bridge (`SkyBridge`), and a
`Vite`/`Rollup` compilation pipeline that pre-compiles each bundled variant into
a chunk. The shells are components under `Source/Shell/`; the only routes are
`Source/pages/index.astro` (the app's own entry, whose workbench layout is
selected through `Shell/RouteShell`), `Source/pages/[...Variant].astro` (one
page per variant, emitted by `getStaticPaths` from `RouteShell.PagesFor`) and
`Source/pages/Isolation.astro` (the Tauri isolation hook).
`Source/Shell/RouteShell.ts` holds the shell table as a mapping onto
[`Wind`][Wind] 🍃's single Route manifest
(`@codeeditorland/wind/Target/Configuration/Route.js` + `RouteCatalog.js`), so
the route that emits pages and the page that renders a component cannot drift.

[`Sky`][Sky] 🌌 is what users see when they open Land. It renders the full
`VS Code` workbench: the editor, side bar, activity bar, status bar and panels.
Themes, icons and UI contributions from extensions appear in the same places
they do in `VS Code`.

The same codebase renders every shell. Users can run Land in the desktop window,
in the browser, or through a node-served page. Each shell loads the same
workbench tree.

[`Sky`][Sky] 🌌 is engineered to:

1. **Render the Editor UI** - Display the full `VS Code` `workbench` with high
   visual fidelity inside a `Tauri` WebView, supporting themes, icons, and
   extension-provided UI contributions.
2. **Bridge Events Bi-Directionally** - Route the 182 generated `sky://`
   channels in `Source/Function/Generated/SkyChannels.ts` between
   [`Mountain`][Mountain] ⛰️ (Rust backend) and the `workbench` (JavaScript
   frontend) through `SkyBridge`, enabling real-time command dispatch, status
   updates, and UI state synchronization. `SkyBridge` is excluded from CI.
3. **Support Every Shell Variant** - Provide Browser, BrowserProxy, Electron,
   [`Mountain`][Mountain] ⛰️, Node, the four Bundled variants and
   `Mountain/WebviewHost` from one codebase, selected at build time via
   `Variant`, `LandRoute` or the profile flags, with conditional dynamic
   imports.
4. **Optimize Delivery** - Use `Astro`'s static generation and selective
   hydration to minimize JavaScript payload, with `@playform/compress` and
   `@playform/inline` for post-build optimization.

```mermaid
graph LR
    SKY["Sky<br/>Astro UI layer<br/>Tauri WebView"] --> WIND["Wind<br/>Electron→Tauri compatibility layer"]
    SKY --> REST["Rest<br/>workbench tree"]
    SKY --> BRIDGE["SkyBridge<br/>event router (Tauri / gRPC)"]
    BRIDGE --> MOUNTAIN["Mountain<br/>Rust backend"]
    WIND --> MOUNTAIN
```

---

## Key Features 🌌

- **Shell Variants, Routed Once.**

    Ten variants are generated into `Source/Shell/RouteShell/Value/Variants.ts`
    as `Variants` in canonical `Common::Domain::RouteShell::Table` order
    (`Type/PackName.ts` and `Value/BundledPages.ts` are rendered from the same
    Table rows by `Maintain Codegen Route`; regenerate rather than editing).
    `Source/Shell/RouteShell/Value/ShellTable.ts` maps each variant
    to one row: `Variant`, `Page`, representative [`Wind`][Wind] 🍃 `RouteID`
    plus every `Routes` id the shell serves, `Shape` (read from
    [`Wind`][Wind] 🍃's `RouteCatalog[RouteID].Shape` -
    `Shell`/`Workbench`/`ExtensionHost`/ `Transport`/`Compile` are read, never
    copied) and `Boot`/`PackName` for bundled pages.
    `Source/Shell/RouteShell.ts` is the router over the `RouteShell/` leaves;
    `Source/Shell/Variants.ts` is the facade over `RouteShell`.

    `Source/pages/[...Variant].astro` emits pages from `PagesFor()` - the
    selected variant, or for `LandRoute` the route's shell page plus
    `Mountain/WebviewHost` for Tauri routes and the matching bundled page when
    `Boot=true` and `Pack` lists it. `Active()` resolves `Variant` (name or
    alias, case-insensitive), else `LandRoute` through [`Wind`][Wind] 🍃's
    `ResolveRoute`, else the profile flags
    [`Mountain`][Mountain] ⛰️/`Electron`/`BrowserProxy`, else `Browser`. The
    workbench layout (`WorkbenchTypeOf`), embedder (`EmbedderOf`) and bundled
    pack (`BundledVariantFor`) derive from the row's [`Wind`][Wind] 🍃 route
    shape. `RouteShell` is the only shell module that reads the shell/variant
    env flags. The pages and `Shell/*.astro` import its helpers, and an unknown
    `Variant` is a build error naming the known variants rather than an empty
    shell. `astro.config.ts` consumes `RouteShell` too: `BundledVariants` is
    `BundledPages`, `Pack` is parsed by `PackList` (unknown pack names refused
    naming the known packs), `PackForRoute` derives the packs from `LandRoute`
    when `Pack` is unset, and an explicit `Variant` is canonicalised/validated
    through `Canonical` before any page builds.

| Variant                     | Page                    | [`Wind`][Wind] 🍃 route | Notes                                                                                                                               |
| --------------------------- | ----------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **Browser**                 | `/Browser`              | `R1`                    | Browser workbench (A1)                                                                                                              |
| **BrowserProxy**            | `/BrowserProxy`         | `R8`                    | Browser workbench with the [`Mountain`][Mountain] ⛰️ service proxy                                                                  |
| **Electron**                | `/Electron`             | `R7`                    | Electron workbench; WKWebView shell polyfills are prepended to the workbench payload by [`Rest`][Rest] ⛱️'s `Rewrite::Payload` (A3) |
| [**Mountain**][Mountain] ⛰️ | `/Mountain`             | `R3`                    | Browser workbench with Mountain-backed providers via the full IPC chain (A2, recommended)                                           |
| **Node**                    | `/Node`                 | `R33`                   | Node-served product shell: renders the workbench template at `out/vs/code/browser/workbench/workbench.html`                         |
| **Bundled/Browser**         | `/Bundled/Browser`      | `R40`                   | Pre-compiled browser chunk under `Target/Static/Bundled/` (`PackName: browser`, `Boot: true`)                                       |
| **Bundled/Electron**        | `/Bundled/Electron`     | `R7`                    | Pre-compiled Electron chunk (`PackName: electron`, `Boot: true`)                                                                    |
| **Bundled/Sessions**        | `/Bundled/Sessions`     | `R40`                   | Bundled sessions entry (`PackName: sessions`, `Boot: true`)                                                                         |
| **Bundled/Workbench**       | `/Bundled/Workbench`    | `R30`                   | Bundled workbench entry (`PackName: workbench`, `Boot: true`)                                                                       |
| **Mountain/WebviewHost**    | `/Mountain/WebviewHost` | `R35`                   | Shell page for `Tauri` extension webview windows                                                                                    |

- **Node Shell as Declared Facts.**

    `Source/Shell/Node.astro` renders from `Source/Shell/Node.ts`, which
    re-exports `Source/Shell/Node/Value/NodeShell.ts` and declares what a
    node-served page must agree with the server about: `BaseSlot`
    (`WORKBENCH_WEB_BASE_URL`), `Entry`
    (`out/vs/code/browser/workbench/workbench.js`), `Placement`
    (`out/vs/code/browser/workbench/workbench.html`), the six `Slots`
    `renderWorkbenchTemplate` substitutes (`WORKBENCH_WEB_BASE_URL`,
    `WORKBENCH_WEB_CONFIGURATION`, `WORKBENCH_NLS_URL`,
    `WORKBENCH_NLS_FALLBACK_URL`, `WORKBENCH_AUTH_SESSION`,
    `WORKBENCH_SCRIPT_NONCE`), `Style`
    (`out/vs/code/browser/workbench/workbench.css`) and `TemplateFile`
    (`vs/code/browser/workbench/workbench.html`). The page and
    [`Rest`][Rest] ⛱️'s placement read the same declaration, and a missing slot
    is checked rather than trusted.

- **SkyBridge Event Router.**

    `Source/Function/Sky/Bridge.ts` is the thin router over the bridge leaves;
    it installs the route-selected host at load (`InstallHostAtLoad`) and
    exports `InstallSkyBridge`, the renderer-bridge selection and the host seam.
    `Source/Function/Sky/Bridge/Function/InstallSkyBridge.ts` installs every
    `sky://*` listener once and resolves after the install and replay drain;
    concurrent calls share one in-flight promise. Installation is skipped when
    `Disable` is `"true"`, `true` or `"1"` in `import.meta.env`, or `"1"`/
    `"true"` in `localStorage`.

    The bridge has one owner per channel: a channel already registered in an
    install pass is reported and skipped. Each handler is wrapped in a try/catch
    and reported to [`Mountain`][Mountain] ⛰️ on failure.
    `Source/Function/Generated/SkyChannels.ts` mirrors every
    [`Mountain`][Mountain] ⛰️ `sky://` emit site (182 channels). Channel names
    are not hand-typed: the bridge modules import `SkyEvent` from
    `@codeeditorland/wind/Target/IPC/SkyEvent.js`, the TS mirror of
    `Common/IPC/SkyEvent.rs`, so drift against [`Mountain`][Mountain] ⛰️'s Rust
    enum fails at type-check time.

    `RendererBridge` is selected from [`Wind`][Wind] 🍃's route transport:
    `Source/Function/Sky/Bridge/Function/SelectRendererBridge.ts` picks
    `TauriBridge` by default, `gRPCBridge` for `VinegRPC`/`VinegRPCWeb` routes,
    and `BrowserBridge` for a browser route without Tauri or gRPC.
    `InstallHost()` installs the selected host once before workbench boot as
    `globalThis.__LAND_HOST__` and `globalThis.__LAND_HOST_INVOKE__`;
    `ResolveHost()` reads the installed host. The gRPC bridge reads the renderer
    endpoint, token and shell injected by [`Mountain`][Mountain] ⛰️'s
    `WindowBuild` (`window.__LAND_GRPC_ENDPOINT__`,
    `window.__LAND_GRPC_TOKEN__`, `window.__LAND_GRPC_SHELL__`), a host object
    (`__LAND_HOST__.gRPCEndpoint`/`gRPCToken`) or the process environment; the
    token never comes from the page URL. [`Vine`][Vine] 🌿 gRPC is
    loopback-only, token-authenticated and optionally TLS-wrapped. Every
    [`Mountain`][Mountain] ⛰️ call from the bridge carries a correlation id
    through `CorrelateInvoke`.

    The 22 domain installers under `Source/Function/Sky/Bridge/` register
    related channel groups:

| Installer                                                        | Responsibility                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Source/Function/Sky/Bridge/InstallBootMarks.ts`                 | Answers `sky://diagnostic/get-boot-marks` with the webview's `performance.mark` entries                                                                                                                                                                                                                                                                                                                        |
| `Source/Function/Sky/Bridge/InstallCommands.ts`                  | Routes `sky://command/execute`, `sky://command/register` and `sky://command/unregister` into the workbench command services                                                                                                                                                                                                                                                                                    |
| `Source/Function/Sky/Bridge/InstallComments.ts`                  | Comment-state mirror and Comments viewlet bridge: registers bridge controllers, applies thread snapshots, relays `cel:comments:*` events and forwards the active thread                                                                                                                                                                                                                                        |
| `Source/Function/Sky/Bridge/InstallDeadChannelListeners.ts`      | Listeners for tree-view create/UI state, configuration, extension lifecycle, security, status bar, terminal pids, debug start/register, workspace trust and window maximize; re-dispatches payloads as `cel:*` DOM events and defers service-backed calls until `__CEL_SERVICES__` is ready                                                                                                                    |
| `Source/Function/Sky/Bridge/InstallDebug.ts`                     | Relays debug and custom-editor channels to `cel:*` DOM events and wires breakpoints to `IDebugService`                                                                                                                                                                                                                                                                                                         |
| `Source/Function/Sky/Bridge/InstallDiagnostics.ts`               | Translates `sky://diagnostics/changed` payloads into `IMarkerService.changeOne` calls                                                                                                                                                                                                                                                                                                                          |
| `Source/Function/Sky/Bridge/InstallEditorAndOutput.ts`           | Bridges editor, workspace, window and output channels to workbench commands and output channels                                                                                                                                                                                                                                                                                                                |
| `Source/Function/Sky/Bridge/InstallEditorOperations.ts`          | Bridges editor decorations, edits, reveals and editor-state events to [`Mountain`][Mountain] ⛰️ IPC; paints editor insets through the exposed `IWebviewService`                                                                                                                                                                                                                                                |
| `Source/Function/Sky/Bridge/InstallFanOut.ts`                    | Generic fan-out for `sky://*` channels that map to a `cel:<prefix>:<action>` DOM `CustomEvent`                                                                                                                                                                                                                                                                                                                 |
| `Source/Function/Sky/Bridge/InstallInlineCompletions.ts`         | Registers the Monaco inline-completions provider that forwards ghost-text requests and their lifecycle to [`Mountain`][Mountain] ⛰️                                                                                                                                                                                                                                                                            |
| `Source/Function/Sky/Bridge/InstallIconThemes.ts`                | Registers the shipped file/product icon theme contributions from the on-disk built-in extensions root when the extension registry contributed none                                                                                                                                                                                                                                                             |
| `Source/Function/Sky/Bridge/InstallLanguageFeatures.ts`          | Registers Monaco language-feature providers that forward `language:provide*` and `language:prepare*` requests to [`Mountain`][Mountain] ⛰️ IPC                                                                                                                                                                                                                                                                 |
| `Source/Function/Sky/Bridge/InstallNotebooks.ts`                 | Notebook lifecycle bridge: registers `sky://notebook/opened`, `sky://notebook/closed` and `sky://notebook/cell-status-bar` as `cel:notebook:*` DOM events; stock `MainThreadNotebook*` owns ext-host notebook flows under native RPC, and the non-native fallback mirrors document changes and kernel/renderer helpers                                                                                        |
| `Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace.ts` | `sky://progress/*`, `sky://terminal/*` and `sky://workspace/*` handlers                                                                                                                                                                                                                                                                                                                                        |
| `Source/Function/Sky/Bridge/InstallSimpleRelays.ts`              | One-line DOM relays for the long tail of Mountain-to-Sky channels, including notification, language configuration and file-dialog handling                                                                                                                                                                                                                                                                     |
| `Source/Function/Sky/Bridge/InstallStatusbar.ts`                 | Routes the five `sky://statusbar/*` channels into the workbench `IStatusbarService`                                                                                                                                                                                                                                                                                                                            |
| `Source/Function/Sky/Bridge/InstallTasksAndDecorations.ts`       | Registers editor decoration create/dispose handlers and the six `sky://output-channel/*` relays                                                                                                                                                                                                                                                                                                                |
| `Source/Function/Sky/Bridge/InstallTests.ts`                     | Test-controller lifecycle bridge into `ITestService`, `ITestProfileService` and `ITestResultService`, plus the `sky://test/*` lifecycle relays                                                                                                                                                                                                                                                                 |
| `Source/Function/Sky/Bridge/InstallTreeView.ts`                  | Two-way tree-view bridge: data provider, selection, expand/collapse, UI state and `sky://tree-view/reveal`                                                                                                                                                                                                                                                                                                     |
| `Source/Function/Sky/Bridge/InstallUIRequests.ts`                | Message, QuickPick and InputBox round-trips resolved back over `ResolveUIRequest`                                                                                                                                                                                                                                                                                                                              |
| `Source/Function/Sky/Bridge/InstallWebView.ts`                   | Webview panel/view/custom-editor fallback channels (yield to stock `MainThreadWebview*`/`MainThreadCustomEditors` under native RPC), `sky://webview/message`, `sky://webview/dispose`, the serializer channels (`sky://webview/registerSerializer` / `unregisterSerializer`), custom-editor backup/hot-exit (`ExtHostCustomEditors$backup`), and the `webview.customEditor.*` outline/navigation effect wiring |

    `InstallSkyBridge` also handles tree-view reveal/refresh and
    `resolveDropFileData` and `NativeOpenExternal` directly, then runs the
    installers concurrently. A failed channel or installer skips the replay
    drain so buffered events are never delivered to a partial bridge. The
    cleanup hook `window.__CEL_SKY_BRIDGE_CLEANUP__` unlistens every channel and
    is called on `unload`.

    > [!NOTE]
    >
    > [`Mountain`][Mountain] ⛰️ relays [`Cocoon`][Cocoon] 🦋 communication. [`Sky`][Sky] 🌌 emits a `sky://` Tauri event;
    > [`Mountain`][Mountain] ⛰️ forwards it to the single-process [`Cocoon`][Cocoon] 🦋 host over [`Vine`][Vine] 🌿 gRPC.

- **Generated Channel Inventory.**

    `Source/Function/Generated/SkyChannels.ts` is written by
    `Maintain Codegen Sync` and mirrors every `Mountain.emit("sky://...")` call
    site. It holds a `SkyChannelName` union of 172 entries, each with `Name`,
    `EmittedFrom`, `ListenedFromSky` and `DomMirror` (the generated `cel:*` DOM
    mirror event name, empty when none), and marks whether [`Sky`][Sky] 🌌 has a
    listener installed. It is autogenerated - never edited by hand. The notebook
    family contributes nine rows - `sky://notebook/opened`, `closed`,
    `cell-status-bar`, `document-changed`, `editor-properties-changed` plus the
    four kernel rows `kernel-registered`, `kernel-updated`, `kernel-removed` and
    `kernel-affinity` - and `sky://editor/tab-close` /
    `sky://editor/tab-group-close` are also in the catalog. Chat and
    language-model state is intentionally not in the catalog: [`Sky`][Sky] 🌌
    has no chat or language-model bridge
    (`InstallChatAgents`/`InstallLanguageModels` do not exist), so no
    `sky://chat/*` or `sky://languageModel/*` channel exists; the stock renderer
    owns `MainThreadChatAgents2`/
    `MainThreadChatSessions`/`MainThreadLanguageModels`, the workbench chat/LM
    services read their own state and the extension-host callbacks go through
    [`Cocoon`][Cocoon] 🦋 reverse routes. Chat and language models are stock
    capabilities: Land ships no model backend, no `defaultChatAgent` and no
    Copilot extension, and does not inject `chat.disableAIFeatures`; the stock
    workbench activates chat when an installed extension registers a default
    chat participant with a language-model provider pointed at the configured
    model endpoint, and keeps its own honest unavailable state when none is
    configured. The stock main-process agent-host channels (`agentHost*`,
    `sshRemoteAgentHost`, `wslRemoteAgentHost`, `devContainerAgentHost`,
    `tunnelAgentHost`, `appleContainerInstaller`, `cloudSandboxPortRelay`) are
    Electron shared-process services Land does not ship, so they stay explicit
    typed disabled rows (`StockChannel`, reason `AgentHostAbsent`) reported
    through [`Mountain`][Mountain] ⛰️'s `KnownUnserved` projection.
    `sky://aiSettingsSearch/*` is owned by the stock renderer
    (`MainThreadAiSettingsSearch`) and the stock extension host; Sky keeps no
    search bridge. `EmittedFrom` is a syntactic scan of
    [`Mountain`][Mountain] ⛰️ emit sites, including `Emit*` helpers whose
    channel is argument 1 (`EmitSky(handle, channel, payload)`,
    `EmitEvent(handle, channel, payload)`) and `LogSkyEmit` channels bound by
    destructuring a tuple-returning helper in the same module
    (`let (Channel, Payload) = AlreadyOpenEvent(uri)`). The catalog holds 182
    rows.

- **Services Bag, Output Registry and Tree Drag/Drop.**

    `Source/Function/Sky/Bridge/Services.d.ts` declares the full
    `__CEL_SERVICES__` bag and `GetServices` provides the aliases used by bridge
    submodules; the output registry (`OutputChannels`) is wired into the
    workbench output panel. A tree drag/drop controller translates
    `tree.handleDrag` / `tree.handleDrop` / `tree.releaseDragOperation` into the
    workbench tree API and answers `sky://tree-view/resolveDropFileData` with
    the retained file bytes.

- **Workbench Lifecycle and Bundled RouteShell.**

    `Source/Workbench/Boot.ts` owns the shared workbench boot lifecycle
    (`InstallWorkbenchHost`, `WaitForTauriInvoke`, `WaitForHostInvoke`,
    `WaitForServices`, `AdvanceWorkbenchLifecycle` and
    `InstallWorkbenchSkyBridge`), and `RouteShell` exposes the bundled page
    variants (`Bundled/Browser`, `Bundled/Electron`, `Bundled/Sessions`,
    `Bundled/Workbench`) alongside the shell rows.

- **[`Rest`][Rest] ⛱️ Workbench Bundle Manifest Mode.**

    `Source/Function/RestBundle.ts` consumes the Rest-owned generated projection
    `@codeeditorland/common/Generated/RestBundle.js` (manifest schema, types and
    `ValidateRestBundleManifest` emitted from the Rest bundle owner) and keeps
    only the shell reader for the `land.rest.bundle.v1` manifest named by
    `LAND_REST_BUNDLE_MANIFEST` (`ReadRestBundle`), computes the runtime URLs
    (`RestBundleRuntime`) and verifies/copies every declared file
    (`CopyRestBundle`) into `Target/RestBundle/<variant>/`. When the variable is
    set, `astro.config.ts` switches to manifest mode: `Pack`, `BundledInputs`
    and `BundledActive` are ignored, Vite never walks the [`Rest`][Rest] ⛱️
    module graph, the manifest is validated at config load, and the preload
    walker follows only `_astro` chunks. `Source/Workbench/Manifest.astro`
    renders the [`Sky`][Sky] 🌌 overlays around the prebuilt [`Rest`][Rest] ⛱️
    entry and imports `manifest.base + manifest.entry` at runtime with
    `@vite-ignore`. In manifest mode, the Electron boot order is NLS ->
    TelemetryBridge -> phase-advance -> [`Wind`][Wind] 🍃 preload -> Electron
    Bootstrap -> manifest entry -> SkyBridge; browser, sessions and workbench
    use NLS -> TelemetryBridge -> manifest entry. An invalid or missing manifest
    throws; there is no silent fallback to modules mode.

- **Polyfill Layer.**

    `Source/Function/Polyfill/` provides the invoke accessors used by
    [`Sky`][Sky] 🌌: `Host.ts` (`HostInvoke` reads the bridge-installed host's
    `Invoke` port, `globalThis.__LAND_HOST__?.Invoke`, falling back to Tauri)
    and `Tauri.ts` (`TauriInvoke`, `Invoke`, `InvokeMountain`). The
    route-selected host seam is installed by `InstallHost()`. Browser/WKWebView
    gaps in the workbench payload itself (for example `requestIdleCallback`,
    `queryLocalFonts`, `__name` and the `Blob` worker URL rewrite) are prepended
    to the workbench payload by [`Rest`][Rest] ⛱️'s `Rewrite::Payload`
    (`Payload/WebViewPolyfills.ts`); the `__name` helper for extension-host
    worker contexts is installed by `Source/Function/Markup/Base.astro`.

- **Shared Content Security Policy.**

    One builder, `Source/Function/CSP.ts`, owns the directive table
    (`ContentSecurityPolicyConfiguration` in
    `Source/Function/CSP/Value/ContentSecurityPolicyConfiguration.ts`,
    `BuildContentSecurityPolicy` in
    `Source/Function/CSP/Function/BuildContentSecurityPolicy.ts`, the pre-built
    `ContentSecurityPolicy` in
    `Source/Function/CSP/Value/ContentSecurityPolicy.ts`). Each shell page
    (`Source/Shell/Browser.astro`, `Source/Shell/BrowserProxy.astro`,
    `Source/Shell/Electron.astro`, `Source/Shell/Mountain.astro`) and
    `Source/pages/index.astro` emits its own
    `<meta http-equiv="Content-Security-Policy">` from that single policy.
    `Source/Function/Markup/Base.astro` carries the document skeleton, the
    `_VSCODE_FILE_ROOT` bootstrap and the `__name` helper - not the policy.

- **Deep [`Wind`][Wind] 🍃 Integration.**

    Consumes [`Wind`][Wind] 🍃's `Electron` → `Tauri` compatibility layer
    directly. The `Source/Workbench/Electron/Wind/Preload.ts` and
    `Source/Workbench/BrowserProxy/Wind/Preload.ts` preloads call
    [`Wind`][Wind] 🍃's `Install()` to set up the `window.vscode` namespace and
    the `ipcRenderer` bridge before the `workbench` loads. [`Wind`][Wind] 🍃
    owns the route catalog (`R1`-`R50`), transport selection and the
    `window.vscode` preload; [`Sky`][Sky] 🌌 consumes them through
    `@codeeditorland/wind`.

- **Build Pipeline.**

    `astro.config.ts` sets `outDir: "./Target"`, `publicDir: "./Public"`, the
    dev server on port 9999 with the checked-in `dev-server.pem` /
    `dev-server-key.pem`, and the `@playform/inline` and `@playform/compress`
    integrations (both skipped when `On` is set). The [`Rest`][Rest] ⛱️ tree is
    resolved through the `@codeeditorland/rest` package - `node_modules` links
    `Element/Rest` - never a sibling `../Rest/Target/...` path, so the workspace
    layout is declared once. Its `astro:build:done` hook copies the verified
    [`Rest`][Rest] ⛱️ bundle files when `LAND_REST_BUNDLE_MANIFEST` is set and
    injects modulepreload links for [`Sky`][Sky] 🌌's own `_astro` chunks.
    `Source/Run.sh` sources the shared [`Rest`][Rest] ⛱️ binary resolver,
    resolves the [`Rest`][Rest] ⛱️ binary, evaluates `Rest Provider` output,
    then runs `astro dev --host`. `Source/prepublishOnly.sh` resolves the
    workspace [`Maintain`][Maintain] 💪🏻 binary (debug then release, accepting
    the `.exe` suffix, with `MaintainBinary` overriding) and invokes
    `Maintain Pages --Variant "${Variant:-}"`. `Source/Run.sh` and
    `Source/prepublishOnly.sh` are [`Sky`][Sky] 🌌's own scripts;
    [`Maintain`][Maintain] 💪🏻 owns the build/update/format CLI.

- **Static Delivery.**

    `Astro`'s static generation plus selective hydration keeps the JavaScript
    payload small; `publicDir` ships `Favicon/`, `Manifest.json` and
    `product.json`.

- **OTLP Telemetry, Development Opt-In.**

    Telemetry is OTLP only and development-opt-in.
    `Source/Workbench/TelemetryBridge.astro` imports
    `Source/Workbench/Electron/OTelBridge.ts` only when `import.meta.env.DEV` is
    true. `OTelBridge.ts` observes buffered `land:*` `mark` and `measure`
    performance entries, turns each into a span with a random 16-hex-character
    span id and one 32-hex-character trace id per page, and POSTs one
    `resourceSpans` payload to the collector's `/v1/traces` endpoint. Span
    timestamps are Unix-epoch nanoseconds; status code is `2` when the span name
    contains `error`, else `1`. The bridge flushes every 2000 ms while spans are
    pending and on `visibilitychange` to `hidden`. It requires
    `import.meta.env.DEV` and both `Capture` and `Emit` to be `"true"` (code
    default `"false"`); the collector base defaults to `http://127.0.0.1:4318`
    under Tauri (POSTing to `<base>/v1/traces`) and the plain browser posts to
    same-origin `/v1/traces`. A failed send marks the collector unavailable for
    the rest of the page life. `Source/Workbench/Electron/Traceparent/Bridge.ts`
    parses and builds W3C traceparent headers in development; `Parse` accepts
    only version `00`, a 32-hex-character trace id and a 16-hex-character span
    id. `Source/Workbench/Boot/Function/AdvanceWorkbenchLifecycle.ts` and
    `Source/Workbench/Boot/Function/InstallWorkbenchSkyBridge.ts` emit `land:*`
    marks for lifecycle and bridge installation. Land's shared telemetry
    environment sets `Capture=false` and `Emit=false`; the `.env.Land.Telemetry`
    overlay at the Land root sets `Emit=false`, `Capture=false`, `Trace=`
    (empty) and `Record=0`; telemetry stays off unless explicitly opted in.

---

## Core Architecture Principles 🏗️

| Principle                | Description                                                                                                                                                                                                                                 | Key Components                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Compatibility**        | High-fidelity `VS Code` UI rendering to maximize compatibility with extensions and workflows                                                                                                                                                | `Source/Workbench/*`, `Source/Shell/*`, `@codeeditorland/rest`                                                      |
| **One Route Manifest**   | Shells are components; `ShellTable` in `Source/Shell/RouteShell/Value/ShellTable.ts` maps every shell onto [`Wind`][Wind] 🍃's single Route manifest and `PagesFor`/`Active` select pages from it - no duplicate variant list or env copies | `Source/Shell/RouteShell.ts`, `Source/Shell/Variants.ts`, `Source/pages/[...Variant].astro`                         |
| **Performance**          | `Astro` static generation and selective hydration minimize JavaScript payload; compressed output                                                                                                                                            | `Astro` build system, `@playform/compress`, `@playform/inline`                                                      |
| **Integration**          | Seamless connection with [`Wind`][Wind] 🍃 (compatibility layer) and [`Mountain`][Mountain] ⛰️ backend through `Tauri` events and IPC; `SkyBridge` is excluded from CI                                                                      | `SkyBridge`, `Source/Function/Polyfill/*`, `Tauri` event listeners                                                  |
| **Route-Selected Host**  | `SelectRendererBridge` selects `TauriBridge`, `gRPCBridge` or `BrowserBridge` from [`Wind`][Wind] 🍃's route transport; `InstallHost()` installs the seam once as `globalThis.__LAND_HOST__`                                                | `Source/Function/Sky/Bridge/Function/SelectRendererBridge.ts`, `Source/Function/Sky/Bridge/Function/InstallHost.ts` |
| **Maintainability**      | UI state driven by [`Wind`][Wind] 🍃 services for predictable data flow; clear boundary between rendering and logic                                                                                                                         | Service consumption pattern, event-driven updates                                                                   |
| **Generated Over Typed** | Channel names come from `SkyEvent` ([`Wind`][Wind] 🍃) and the channel inventory is generated; no parallel hand-maintained string table                                                                                                     | `Source/Function/Generated/SkyChannels.ts`, `SkyEvent`, `Source/Function/Sky/Bridge.ts`                             |
| **Policy Per Page**      | Every shell page owns its CSP; the shared layout owns the skeleton and bootstrap, never the policy                                                                                                                                          | `Source/Shell/*.astro`, `Source/pages/index.astro`, `Source/Function/Markup/Base.astro`                             |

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
        subgraph ROUTE["Shell/RouteShell.ts - Route Mapping"]
            RouteShell["ShellTable + Active/PagesFor - 10 shells over Wind routes"]:::sky
        end
        subgraph SHELLS["Shell/ - Variant Shells"]
            BrowserShell["Browser / BrowserProxy"]:::sky
            ElectronShell["Electron - WKWebView payload polyfills"]:::sky
            MountainShell["Mountain + Mountain/WebviewHost"]:::sky
            NodeShell["Node - workbench template"]:::sky
            BundledShells["Bundled/ - Browser, Electron, Sessions, Workbench"]:::sky
        end
        subgraph WORKBENCH["Workbench/ - Component Implementations"]
            ElectronWB["Electron/ - Layout, Bootstrap, Workbench, OTel, Traceparent, Wind Preload"]:::sky
            BrowserProxyWB["BrowserProxy/ - Layout, Workbench, Services/Proxy, Wind/Preload"]:::sky
            MountainWB["Mountain.astro - phase advance"]:::sky
            BundledWB["Bundled/ - pre-compiled entries"]:::sky
        end
        subgraph FUNC["Function/"]
            SkyBridge["Sky/Bridge.ts + InstallSkyBridge - 182 sky:// channels"]:::bridge
            Polyfills["Polyfill/ - Host, Tauri invoke accessors"]:::poly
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

    IndexPage --> ROUTE
    VariantPage --> ROUTE
    ROUTE --> SHELLS
    SHELLS --> WORKBENCH
    WORKBENCH --> WindPreload
    WindPreload --> WindServices
    WORKBENCH -- loads --> VSCodeUI
    WORKBENCH --> SkyBridge
    SkyBridge -- sky:// events --> TauriAPI
    SkyBridge -- Vine gRPC --> MountainCore
    SkyBridge --> SkyEvent
    Channels --> SkyBridge
    Polyfills --> WORKBENCH
    WindServices -- tauri::invoke --> TauriAPI
    TauriAPI -- commands + events --> MountainCore
    MountainCore -- sky:// emit --> TauriAPI
```

**Connection paths:**

| Path                                                        | Protocol                                                      | Use Case                                                                          |
| ----------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [`Sky`][Sky] 🌌 → [`Mountain`][Mountain] ⛰️ via `SkyBridge` | `Tauri` `sky://` events + `invoke`, or [`Vine`][Vine] 🌿 gRPC | Command dispatch, UI state sync, notifications                                    |
| [`Sky`][Sky] 🌌 → `@codeeditorland/rest`                    | Package-resolved static tree                                  | Load the `VS Code` workbench tree and extensions                                  |
| [`Sky`][Sky] 🌌 → [`Wind`][Wind] 🍃                         | Package dependency + direct calls                             | Consume the `Electron`→`Tauri` compatibility layer and route catalog              |
| [`Sky`][Sky] 🌌 → `Wind/Target/IPC/SkyEvent.js`             | TypeScript import                                             | Channel names - the TS mirror of `Common/IPC/SkyEvent.rs`                         |
| [`Sky`][Sky] 🌌 → [`Worker`][Worker] 🍩                     | Package dependency or `/Worker/*.js`                          | Load the service-worker CSS loader, Trusted Types policy and registration scripts |
| [`Wind`][Wind] 🍃 → [`Mountain`][Mountain] ⛰️               | `Tauri` `invoke` or [`Vine`][Vine] 🌿 gRPC                    | IPC command invocation                                                            |
| [`Mountain`][Mountain] ⛰️ → [`Sky`][Sky] 🌌                 | `Tauri` emit `sky://`                                         | Backend-to-frontend events (182 generated channels)                               |
| `SkyBridge` → `workbench`                                   | `__CEL_SERVICES__` bag                                        | Bridge installs handlers into exposed workbench services                          |
| `workbench` → [`Mountain`][Mountain] ⛰️                     | `__LAND_HOST_INVOKE__` / [`Wind`][Wind] 🍃 invoke             | Workbench requests to [`Mountain`][Mountain]                                      |
| `Node` shell → [`Rest`][Rest] ⛱️ server                     | `Placement` row applied by [`Maintain`][Maintain] 💪🏻          | `out/vs/code/browser/workbench/workbench.html`                                    |

---

## Key Components 🧩

| Component                           | Path                                                                                                             | Description                                                                                                                                                                                                                                                                                                                                        |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| index.astro                         | `Source/pages/index.astro`                                                                                       | The app's own entry: selects a workbench layout from `Variant`, `LandRoute` or the profile flags, emits its own CSP                                                                                                                                                                                                                                |
| Variant route                       | `Source/pages/[...Variant].astro`                                                                                | The only route that turns shells into pages; `getStaticPaths` emits the selected variant (and bundled shells when `Boot=true`)                                                                                                                                                                                                                     |
| Isolation                           | `Source/pages/Isolation.astro`                                                                                   | Tauri isolation hook                                                                                                                                                                                                                                                                                                                               |
| Variants                            | `Source/Shell/Variants.ts`                                                                                       | Facade over `RouteShell`; `Active()` resolution (`Variant`, then `LandRoute`, then [`Mountain`][Mountain] ⛰️/`Electron`/`BrowserProxy`, default `Browser`)                                                                                                                                                                                         |
| Shell table                         | `Source/Shell/RouteShell/Value/ShellTable.ts`                                                                    | Ten shell rows mapped onto [`Wind`][Wind] 🍃's Route catalog                                                                                                                                                                                                                                                                                       |
| Shells                              | `Source/Shell/*.astro`                                                                                           | Browser, BrowserProxy, Electron, [`Mountain`][Mountain] ⛰️, Node, Bundled/{Browser,Electron,Sessions,Workbench}, Mountain/WebviewHost                                                                                                                                                                                                              |
| Node Shell Declaration              | `Source/Shell/Node.ts`                                                                                           | `NodeShell`: `BaseSlot`, `Entry`, `Placement`, six `Slots`, `Style`, `TemplateFile` - read by the page and by [`Rest`][Rest] ⛱️'s placement                                                                                                                                                                                                        |
| SkyBridge                           | `Source/Function/Sky/Bridge.ts`                                                                                  | Thin router over the bridge leaves; installs the host seam at load and exports `InstallSkyBridge`, the renderer bridge selection and correlation helpers                                                                                                                                                                                           |
| SkyBridge Install                   | `Source/Function/Sky/Bridge/Function/InstallSkyBridge.ts`                                                        | Installs every `sky://*` listener once, runs the 22 domain installers and drains replay                                                                                                                                                                                                                                                            |
| SkyBridge Submodules                | `Source/Function/Sky/Bridge/`                                                                                    | 22 `Install*.ts` domain installers plus `ApplyHTMLToWebView`, `BuildOpenArg`, `CelDispatchTracking`, `Correlation`, `Diagnostic`, `Notification`, `OutputChannels`, `ProbeServices`, `Progress`, `Relay`, `ReplayEvents` and `Services.d.ts`                                                                                                       |
| Renderer Bridge                     | `Source/Function/Sky/Bridge/Function/SelectRendererBridge.ts`                                                    | Selects `TauriBridge`, `gRPCBridge` or `BrowserBridge` from [`Wind`][Wind] 🍃's route transport                                                                                                                                                                                                                                                    |
| Host Seam                           | `Source/Function/Sky/Bridge/Function/InstallHost.ts`                                                             | Installs the selected host as `globalThis.__LAND_HOST__` / `__LAND_HOST_INVOKE__`                                                                                                                                                                                                                                                                  |
| Generated Channels                  | `Source/Function/Generated/SkyChannels.ts`                                                                       | Autogenerated `SkyChannelName` union: 182 `sky://` entries with listener coverage                                                                                                                                                                                                                                                                  |
| Generated Identity                  | `@codeeditorland/common/Generated/ProductIdentity.js` (`Element/Common/TypeScript/Generated/ProductIdentity.ts`) | Generated product identity constants from `Public/product.json` (single Common package; no Sky mirror)                                                                                                                                                                                                                                             |
| Polyfills                           | `Source/Function/Polyfill/`                                                                                      | `Host.ts` (host invoke accessor) and `Tauri.ts` (`TauriInvoke`, `Invoke`, `InvokeMountain`)                                                                                                                                                                                                                                                        |
| Electron Workbench                  | `Source/Workbench/Electron/`                                                                                     | A3 variant: `Layout.astro`, `Bootstrap.ts`, `Workbench.ts`, `OTelBridge.ts`, `Traceparent/`, `Wind/Preload.ts`, `WorkerBundleImports.astro`                                                                                                                                                                                                        |
| BrowserProxy Workbench              | `Source/Workbench/BrowserProxy/`                                                                                 | A1 variant: `Layout.astro`, `Workbench.ts`, `Services/Proxy.ts`, `Wind/Preload.ts`                                                                                                                                                                                                                                                                 |
| [`Mountain`][Mountain] ⛰️ Workbench | `Source/Workbench/Mountain.astro`                                                                                | A2 variant: `NLS`, `TelemetryBridge` and phase advance before the workbench import                                                                                                                                                                                                                                                                 |
| Manifest Workbench                  | `Source/Workbench/Manifest.astro`                                                                                | Manifest-mode shell: renders NLS/telemetry/phase/preload/bootstrap/SkyBridge overlays around `manifest.base + manifest.entry`; requires `LAND_REST_BUNDLE_MANIFEST`                                                                                                                                                                                |
| Bundled Workbench                   | `Source/Workbench/Bundled/`                                                                                      | Pre-compiled entries: Browser, Electron, Sessions, Workbench (`Entry.ts` + `Layout.astro`)                                                                                                                                                                                                                                                         |
| [`Rest`][Rest] ⛱️ Bundle            | `Source/Function/RestBundle.ts`                                                                                  | Build-time shell over the Rest-owned generated manifest projection: `ReadRestBundle`, generated `ValidateRestBundleManifest`, `RestBundleRuntime`, `CopyRestBundle` (schema/types/validator owned by `Element/Rest/Configuration/Source/Bundle/Manifest/Schema.rs`)                                                                                |
| Base Layout                         | `Source/Function/Markup/Base.astro`                                                                              | Document skeleton, manifest link, `_VSCODE_FILE_ROOT`, `__name` helper, `Meta`/`Meta` slot                                                                                                                                                                                                                                                         |
| Meta                                | `Source/Function/Meta.astro`                                                                                     | Meta tag component                                                                                                                                                                                                                                                                                                                                 |
| Shared                              | `Source/Function/Shared.ts`                                                                                      | `On` and `Bust` build-time helpers                                                                                                                                                                                                                                                                                                                 |
| Debug                               | `Source/Function/Debug.ts`                                                                                       | `On`, `Host`, `Link`, `External`, `Static` and `validateVSCodeOutput` build helpers                                                                                                                                                                                                                                                                |
| astro.config.ts                     | `astro.config.ts`                                                                                                | `Astro` + `Vite` configuration: `outDir`, `publicDir`, port 9999, Inline/Compress, [`Rest`][Rest] ⛱️ resolution, manifest mode, `astro:build:done` bundle copy/modulepreload                                                                                                                                                                       |
| Smoke Test                          | `Source/Function/SmokeTest/`                                                                                     | Smoke test utilities                                                                                                                                                                                                                                                                                                                               |
| Tests                               | `Test/*.test.ts`                                                                                                 | `vitest` suite pinning `BuildOpenArg` URI normalisation, CSP, the product-plane boundary, `RouteShell` route → shell → page selection, the [`Rest`][Rest] ⛱️ bundle manifest, renderer-bridge selection and the bridge installers (comments, editor, language features, notebooks, notifications, SCM, terminal, tree view, webview, workbench UI) |
| Export                              | `Source/Export.ts`                                                                                               | [`Sky`][Sky] 🌌's export dialect and payload contracts                                                                                                                                                                                                                                                                                             |
| env.d.ts                            | `Source/env.d.ts`                                                                                                | `TypeScript` environment declarations                                                                                                                                                                                                                                                                                                              |
| Template                            | `Template.rs`                                                                                                    | The Element index card (`Element/README.md`) composed with Topcoat's `view!`                                                                                                                                                                                                                                                                       |

```mermaid
graph TB
    PAGES["pages/<br/>index / [...Variant] / Isolation"] --> ROUTE["Shell/RouteShell.ts<br/>10 shells over Wind routes"]
    ROUTE --> SHELLS["Shell/<br/>Browser / BrowserProxy / Electron<br/>Mountain / Node / Bundled / WebviewHost"]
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
│   │   ├── RouteShell.ts           # Router over the shell table / route selection
│   │   ├── Variants.ts             # Facade over RouteShell
│   │   ├── RouteShell/
│   │   │   ├── Value/{Variants,ShellTable,BundledPages}.ts
│   │   │   ├── Selection/{Active,Canonical,PagesFor,PackList,BundleOn,RestBundleOn}.ts
│   │   │   ├── Derive/{ShellForRoute,WorkbenchTypeOf,EmbedderOf,BundledVariantFor,LayoutOfShape,PackForRoute,RouteOfShell,RoutesServedBy,BridgeOf,ValidateShellRow}.ts
│   │   │   └── Type/{Variant,ShellRow,WorkbenchType,Embedder,PackName}.ts
│   │   ├── Browser.astro           # Browser shell (A1)
│   │   ├── BrowserProxy.astro      # Browser + services proxy
│   │   ├── Electron.astro          # Electron workbench shell (A3)
│   │   ├── Mountain.astro          # Mountain providers (A2)
│   │   ├── Mountain/
│   │   │   └── WebviewHost.astro   # Shell for extension webview windows
│   │   ├── Node.astro              # Node-served workbench template page
│   │   ├── Node.ts                 # NodeShell router
│   │   ├── Node/
│   │   │   ├── Value/NodeShell.ts  # NodeShell declaration (slots, placement)
│   │   │   └── Type/NodeShell.ts
│   │   └── Bundled/
│   │       ├── Browser.astro
│   │       ├── Electron.astro
│   │       ├── Sessions.astro
│   │       └── Workbench.astro
│   ├── Workbench/
│   │   ├── Browser.astro           # Minimal browser workbench loader
│   │   ├── BrowserTest.astro       # Browser workbench diagnostic page
│   │   ├── Default.astro           # Base workbench entry
│   │   ├── Mountain.astro          # A2 workbench with phase advance
│   │   ├── Manifest.astro          # Manifest-mode shell around the prebuilt Rest bundle
│   │   ├── NLS.astro               # NLS configuration script
│   │   ├── TelemetryBridge.astro   # Dev-only OTLP loader
│   │   ├── Boot.ts                 # Shared boot helpers
│   │   ├── Boot/                   # Function/ and Type/ boot leaves
│   │   ├── BrowserProxy/
│   │   │   ├── Layout.astro
│   │   │   ├── Workbench.ts
│   │   │   ├── Services/Proxy.ts
│   │   │   └── Wind/Preload.ts
│   │   ├── Electron/
│   │   │   ├── Layout.astro
│   │   │   ├── Bootstrap.ts
│   │   │   ├── Workbench.ts
│   │   │   ├── OTelBridge.ts
│   │   │   ├── Traceparent/
│   │   │   ├── Wind/Preload.ts
│   │   │   └── WorkerBundleImports.astro
│   │   └── Bundled/
│   │       ├── Browser/            # Entry.ts + Layout.astro
│   │       ├── Electron/
│   │       ├── Sessions/
│   │       └── Workbench/
│   ├── Function/
│   │   ├── CSP.ts                  # Shared Content-Security-Policy router
│   │   ├── CSP/                    # Function/, Type/, Value/ leaves
│   │   ├── Sky/Bridge.ts           # SkyBridge thin router
│   │   ├── Sky/Bridge/             # 22 Install*.ts domain installers + helpers
│   │   ├── Sky/Bridge/Function/    # InstallSkyBridge, SelectRendererBridge, InstallHost, ...
│   │   ├── RestBundle.ts           # Rest bundle manifest router
│   │   ├── RestBundle/             # Function/, Type/, Value/ leaves
│   │   ├── Generated/SkyChannels.ts # 182 sky:// channels (generated)
│   │   ├── (ProductIdentity.ts is generated into Element/Common/TypeScript/Generated, not Sky)
│   │   ├── Polyfill/               # Host.ts, Tauri.ts invoke accessors
│   │   ├── Markup/Base.astro       # Document skeleton + bootstrap
│   │   ├── Meta.astro
│   │   ├── Shared.ts
│   │   ├── Debug.ts
│   │   └── SmokeTest/
│   ├── Generated/DTO/              # Generated DTO declarations
│   ├── Export.ts                   # Export dialect and payload contracts
│   └── env.d.ts                    # TypeScript environment declarations
├── Public/                         # Favicon/, Manifest.json, product.json
├── Target/                         # Build output (outDir)
├── Model/                          # Changes.md, Commands.md
├── Test/                           # vitest suite + FakeBridge/ helpers
├── Documentation/
│   └── GitHub/                     # Architecture.md, DeepDive.md, README.md
├── astro.config.ts                 # Astro + Vite configuration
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

[`Sky`][Sky] 🌌 is the UI layer that renders inside the `Tauri` WebView,
consuming [`Wind`][Wind] 🍃's `Electron` → `Tauri` compatibility layer. It
connects the user interface to the [`Mountain`][Mountain] ⛰️ backend through
`Tauri`'s IPC and event system and, on `VinegRPC`/`VinegRPCWeb` routes, through
[`Vine`][Vine] 🌿 gRPC.

| Role                   | Description                                                                                                                                                                                                                                              |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Depends on**         | [`Wind`][Wind] 🍃 (`Electron`→`Tauri` compatibility layer and route catalog), `@codeeditorland/rest` (workbench tree), `@codeeditorland/common`, `@codeeditorland/worker`, [`Mountain`][Mountain] ⛰️ (backend via `Tauri` IPC or [`Vine`][Vine] 🌿 gRPC) |
| **Consumed by**        | End users (the editor UI); [`Mountain`][Mountain] ⛰️ bundles `Sky/Target` into the app resources                                                                                                                                                         |
| **Protocol**           | `Tauri` IPC (`invoke` + `listen`), `sky://` `Tauri` events, [`Vine`][Vine] 🌿 gRPC (`gRPCBridge`) on `VinegRPC`/`VinegRPCWeb` routes                                                                                                                     |
| **Correlated Element** | [`Cocoon`][Cocoon] 🦋 (vanilla `VS Code` extension host hosted from [`Rest`][Rest] ⛱️, single-process)                                                                                                                                                   |

[`Sky`][Sky] 🌌 communicates with [`Mountain`][Mountain] ⛰️ via `SkyBridge`'s
`sky://` `Tauri` event channels and [`Wind`][Wind] 🍃's `invoke` IPC. It loads
the `VS Code` workbench tree from `@codeeditorland/rest` and mounts it in the
DOM, with environment-variable-driven variant selection at build time.

```mermaid
sequenceDiagram
    participant SKY as Sky UI
    participant WIND as Wind services
    participant HOST as RendererBridge
    participant MTN as Mountain backend
    SKY->>WIND: Consume Wind compatibility layer
    WIND->>HOST: invoke command
    HOST->>MTN: MountainIPCInvoke / Vine gRPC
    MTN-->>HOST: Result / sky:// event
    HOST-->>SKY: SkyBridge relay
    alt Event is a sky:// channel
        SKY->>SKY: Dispatch to workbench handler
    else Direct state update
        SKY->>SKY: Re-render component
    end
```

### Integration 🔗

| Consumer                    | How [`Sky`][Sky] 🌌 Is Used                                                                                                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [**Mountain**][Mountain] ⛰️ | Bundles `Sky/Target` into the app resources; hosts the WebView                                                                                                                       |
| [**Wind**][Wind] 🍃         | Provides the `Electron`→`Tauri` compatibility layer [`Sky`][Sky] 🌌 consumes, the route catalog, and the `SkyEvent` table (`Target/IPC/SkyEvent.js`)                                 |
| [**Rest**][Rest] ⛱️         | Publishes the compiled `VS Code` workbench tree [`Sky`][Sky] 🌌 resolves through the `@codeeditorland/rest` package                                                                  |
| [**Cocoon**][Cocoon] 🦋     | The single-process Node extension host; [`Sky`][Sky] 🌌 reaches it through [`Mountain`][Mountain] ⛰️'s relay over [`Vine`][Vine] 🌿 gRPC                                             |
| [**Worker**][Worker] 🍩     | Provides the service-worker scripts (`CSS/Load.js`, `Policy.js`, `Register.js`); `Bundle=true` imports them from `@codeeditorland/worker`, otherwise the shells fetch `/Worker/*.js` |
| [**Maintain**][Maintain] 💪🏻 | `prepublishOnly` runs `Maintain Pages --Variant`; in manifest mode `astro:build:done` copies the manifest's bundle files                                                             |
| **Tauri**                   | Provides the window, `invoke`, `listen` and `sky://` event transport                                                                                                                 |

### Channel Authority 🧭

`sky://` is the only channel vocabulary, and it is owned upstream:

- `Source/Function/Generated/SkyChannels.ts` - autogenerated by
  `Maintain Codegen Sync`; the `SkyChannelName` union holds 182 entries, each
  marked with whether [`Sky`][Sky] 🌌 has a listener.
- `SkyEvent` - imported from `@codeeditorland/wind/Target/IPC/SkyEvent.js`, the
  TS mirror of `Common/IPC/SkyEvent.rs`, so a rename on the Rust side fails the
  type-check instead of silently unmarshalling nothing.
- `SkyBridge` - the single subscriber;
  `Source/Function/Sky/Bridge/Function/InstallSkyBridge.ts` installs every
  listener once, one owner per channel, and submodules own one concern each and
  never introduce a literal channel string of their own.

### The Polyfill Rule 📏

Browser/WKWebView gaps in the workbench payload are prepended to the workbench
entry by [`Rest`][Rest] ⛱️'s `Rewrite::Payload` (`Payload/WebViewPolyfills.ts`);
the page-level `__name` shim comes from `Source/Function/Markup/Base.astro`.
[`Sky`][Sky] 🌌's `Source/Function/Polyfill/` holds the invoke accessors
(`Host.ts` and `Tauri.ts`) used by the bridge and boot helpers. No polyfill
imports a telemetry client: telemetry is OTLP only and development-opt-in, and
the OTLP bridge is loaded only in development.

---

## Getting Started 🚀

### Prerequisites 📦

- `Node.js` v24 (the repository root pins `24.22.3` in `.nvmrc`)
- `pnpm` (the root `packageManager` pins `pnpm@12.30.1`; workspace-aware:
  `node_modules/@codeeditorland/rest` links `Element/Rest`)
- `Tauri` development environment (for full WebView integration)
- A built [`Maintain`][Maintain] 💪🏻 binary for `prepublishOnly`
  (`Maintain Pages`)

### Install 📦

[`Sky`][Sky] 🌌 is a private workspace package (`"private": true`,
`publishConfig.access: "restricted"`): it is installed from the
[`Land`][Land] 🏞️ workspace, not from a registry.

```bash
cd Element/Sky
pnpm install
```

### Build 📦

```bash
# Dev server on port 9999 with the checked-in dev-server certificate
Variant=Mountain pnpm run Run

# Production pages through Maintain (Source/prepublishOnly.sh)
Variant=Mountain pnpm run prepublishOnly
```

### Variants 🧭

Select the shell with `Variant` (or the profile flags [`Mountain`][Mountain] ⛰️,
`Electron`, `BrowserProxy`):

```bash
# A2: Mountain workbench (recommended)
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

| Package                  | Version  | Purpose                                                                                |
| ------------------------ | -------- | -------------------------------------------------------------------------------------- |
| `astro`                  | `7.5.3`  | UI framework                                                                           |
| `vite`                   | `8.4.6`  | Module bundler                                                                         |
| `typescript`             | `7.1.2`  | Type checking                                                                          |
| `vitest`                 | `5.1.2`  | Test runner (dev)                                                                      |
| `@codeeditorland/wind`   | `0.0.1`  | [`Wind`][Wind] 🍃 `Electron`→`Tauri` compatibility layer, route catalog and `SkyEvent` |
| `@codeeditorland/rest`   | `0.0.1`  | [`Rest`][Rest] ⛱️ `VS Code` workbench tree                                             |
| `@codeeditorland/common` | `0.0.1`  | Shared IPC type definitions                                                            |
| `@codeeditorland/worker` | `0.0.1`  | [`Worker`][Worker] 🍩 web worker implementations                                       |
| `@playform/build`        | `0.3.6`  | Build pipeline integration                                                             |
| `@playform/compress`     | `0.2.6`  | Post-build HTML/CSS/JS compression                                                     |
| `@playform/inline`       | `0.1.4`  | Inline critical assets                                                                 |
| `@tauri-apps/api`        | `2.13.0` | Tauri bridge invoke/listen API                                                         |
| `@astrojs/ts-plugin`     | `1.11.1` | Astro TypeScript plugin (dev)                                                          |

---

## Security 🔒

[`Sky`][Sky] 🌌 enforces security at multiple layers:

| Layer                       | Mechanism                                                                                                                                                                               |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Content Security Policy** | `Source/Function/CSP.ts` owns the one directive table; each shell page and `pages/index.astro` emits `<meta http-equiv="Content-Security-Policy">` from it                              |
| **Protocol Boundary**       | `sky://` event channels segregate UI and backend communication; no direct DOM access from Rust; [`Vine`][Vine] 🌿 gRPC is loopback-only, token-authenticated and optionally TLS-wrapped |
| **WKWebView Sandbox**       | macOS WebView process isolation with no filesystem or network access beyond `Tauri` grants                                                                                              |
| **Dependency Integrity**    | All packages pinned by version and the workspace `pnpm-lock.yaml`; the package is private with `publishConfig.access: "restricted"` and `provenance: true`                              |
| **Astro Build**             | Static generation eliminates the server-side rendering attack surface; the Node shell is served by [`Rest`][Rest] ⛱️, not by [`Sky`][Sky] 🌌                                            |
| **Tauri CSP**               | [`Mountain`][Mountain] ⛰️'s `tauri.conf.json` carries a WebView CSP (`csp` / `devCsp`) as defence in depth                                                                              |

---

## Compatibility 🔌

[`Sky`][Sky] 🌌 is designed to be compatible with:

| Target                              | Integration                                                                                                                             |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| [**Wind**][Wind] 🍃                 | Consumes the `Electron`→`Tauri` compatibility layer within the same `Tauri` WebView; the route catalog resolves through this dependency |
| [**Mountain**][Mountain] ⛰️         | Connects via `SkyBridge` `sky://` `Tauri` events and `invoke` IPC; [`Vine`][Vine] 🌿 gRPC on `VinegRPC`/`VinegRPCWeb` routes            |
| [**Cocoon**][Cocoon] 🦋             | Single-process Node extension host; [`Sky`][Sky] 🌌 reaches it through [`Mountain`][Mountain] ⛰️'s relay over [`Vine`][Vine] 🌿 gRPC    |
| [**Rest**][Rest] ⛱️                 | Loads the `VS Code` workbench tree from the `@codeeditorland/rest` package                                                              |
| [**Worker**][Worker] 🍩             | Loads the Worker's CSS loader, Trusted Types policy and registration scripts in that order                                              |
| **VS Code Extensions**              | Renders extension-contributed UI (webviews, status bar items, tree views) with native fidelity                                          |
| **Tauri v2**                        | Built against `Tauri` v2 API for window management and IPC                                                                              |
| **Node / [`Rest`][Rest] ⛱️ server** | `Source/Shell/Node.astro` renders the workbench template [`Rest`][Rest] places at `out/vs/code/browser/workbench/workbench.html`        |

---

## API Reference 📖

- [SkyBridge Event Channels](https://github.com/CodeEditorLand/Sky/tree/Current/Source/Function/Sky/Bridge.ts) -
  routing for the 182 `sky://` channels, with the 22 domain installers in
  `Source/Function/Sky/Bridge/`
- [Generated Channels](https://github.com/CodeEditorLand/Sky/tree/Current/Source/Function/Generated/SkyChannels.ts) -
  the generated `SkyChannelName` union and listener coverage
- [Shell Variants](https://github.com/CodeEditorLand/Sky/tree/Current/Source/Shell/Variants.ts) -
  the variant list and `Active()` resolution
- [Page Routes](https://github.com/CodeEditorLand/Sky/tree/Current/Source/pages/) -
  `index.astro`, `[...Variant].astro` and `Isolation.astro`
- [Workbench Implementations](https://github.com/CodeEditorLand/Sky/tree/Current/Source/Workbench/) -
  layout, bootstrap and workbench loaders
- [Security Policy](https://github.com/CodeEditorLand/Sky/security/policy) -
  reporting security vulnerabilities for [`Sky`][Sky] 🌌

---

## Related Documentation 📖

- [Architecture](https://github.com/CodeEditorLand/Sky/tree/Current/Documentation/GitHub/Architecture.md) -
  internal module structure
- [Deep Dive](https://github.com/CodeEditorLand/Sky/tree/Current/Documentation/GitHub/DeepDive.md) -
  in-depth technical details
- [Land Documentation](https://github.com/CodeEditorLand/Land/tree/Current/Documentation/GitHub/README.md) -
  Complete documentation index
- [Why Tauri](https://Editor.Land/Doc/why-tauri) - Design rationale for Tauri
- [`Wind`][Wind] 🍃 - `Electron`→`Tauri` compatibility layer and route catalog
  that [`Sky`][Sky] 🌌 consumes
- [`Rest`][Rest] ⛱️ - Compiled `VS Code` workbench tree that [`Sky`][Sky] 🌌
  loads
- [`Cocoon`][Cocoon] 🦋 - Single-process Node extension host (correlated
  frontend element)
- [`Worker`][Worker] 🍩 - Service worker for caching and offline support
- [`Mountain`][Mountain] ⛰️ - Native desktop shell and backend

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

[**Land**][Land] 🏞️ is proud to be an open-source endeavor. Our journey is
significantly supported by the organizations and projects that believe in the
future of open-source software.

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

**Project Maintainers:** Source Open
([Source/Open@Editor.Land](mailto:Source/Open@Editor.Land)) |
[GitHub Repository](https://github.com/CodeEditorLand/Sky) |
[Report an Issue](https://github.com/CodeEditorLand/Sky/issues)

---

## Reference Links 🔗

[Air]: https://github.com/CodeEditorLand/Air
[Cache]: https://github.com/CodeEditorLand/Cache
[Cocoon]: https://github.com/CodeEditorLand/Cocoon
[Common]: https://github.com/CodeEditorLand/Common
[Echo]: https://github.com/CodeEditorLand/Echo
[Editor]: https://github.com/DependencyCodeEditorLand/Editor
[Exchange]: https://github.com/CodeEditorLand/Exchange
[Grove]: https://github.com/CodeEditorLand/Grove
[Land]: https://github.com/CodeEditorLand/Land
[Maintain]: https://github.com/CodeEditorLand/Maintain
[Mist]: https://github.com/CodeEditorLand/Mist
[Mountain]: https://github.com/CodeEditorLand/Mountain
[Rest]: https://github.com/CodeEditorLand/Rest
[SideCar]: https://github.com/CodeEditorLand/SideCar
[Sky]: https://github.com/CodeEditorLand/Sky
[Vine]: https://github.com/CodeEditorLand/Vine
[Water]: https://github.com/CodeEditorLand/Water
[Wind]: https://github.com/CodeEditorLand/Wind
[Worker]: https://github.com/CodeEditorLand/Worker
