# [`Sky`][Sky] 🌌 - Deep Dive

[`Sky`][Sky] 🌌 is the UI shell and bridge layer of the Land ecosystem. It
renders the editor interface inside the Tauri webview with Astro, consumes
[`Wind`][Wind] 🍃's services and route catalog, loads [`Rest`][Rest] ⛱️'s
compiled workbench tree, and routes `sky://` events through `SkyBridge`.

---

## Table of Contents 📑

1. [Architecture](#architecture)
2. [Key Modules](#key-modules)
3. [Sky Bridge](#sky-bridge)
4. [Shell Variants](#shell-variants)
5. [Content Security Policy](#content-security-policy)
6. [Route Mapping](#route-mapping)
7. [Telemetry](#telemetry)
8. [Build](#build)
9. [Integration Points](#integration-points)
10. [Configuration](#configuration)
11. [Related Documentation](#related-documentation)

---

## Architecture 🏗️

[`Sky`][Sky] 🌌 has three tiers: pages and shells that define webview entry
points, workbench components that compose the editor layout, and function
modules that provide CSP, bridging, polyfills, and generated channel data.

```mermaid
graph TB
    subgraph "Sky - UI Shell Layer"
        Pages["pages/<br/>index / [...Variant] / Isolation"]
        RouteShell["Shell/RouteShell.ts<br/>10 shells over Wind routes"]
        Shells["Shell/*.astro<br/>Browser / BrowserProxy / Electron / Mountain / Node / Bundled/* / WebviewHost"]
        Workbenches["Workbench Components<br/>Browser / Default / Mountain / Electron / BrowserProxy / Bundled / Manifest"]
        Functions["Function/<br/>CSP \ Sky/Bridge \ Polyfill \ RestBundle \ Generated \ Markup"]
    end

    subgraph "Wind - UI Services"
        WindServices["Wind services"]
        RouteCatalog["Route catalog"]
        TauriIntegrations["Tauri IPC integrations"]
    end

    subgraph "Mountain - Rust Backend"
        TauriEvents["Tauri event system"]
        MountainCore["Mountain core"]
    end

    Pages --> RouteShell
    RouteShell --> Shells
    Shells --> Workbenches
    Workbenches --> Functions
    Functions --> WindServices
    RouteCatalog --> WindServices
    WindServices --> TauriIntegrations
    TauriIntegrations --> TauriEvents
    TauriEvents --> MountainCore
```

---

## Key Modules 🗺️

| Path                                                                                                             | Description                                                                                     |
| :--------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------- |
| `Source/Shell/Variants.ts`                                                                                       | Facade re-exporting the route-shell selection and table                                         |
| `Source/Shell/RouteShell.ts`                                                                                     | Shell table, selection order and page derivation over [`Wind`][Wind] 🍃's Route catalog         |
| `Source/Shell/RouteShell/Value/Variants.ts`                                                                      | The ten shell variant names                                                                     |
| `Source/Shell/RouteShell/Value/ShellTable.ts`                                                                    | Shell rows mapped onto [`Wind`][Wind] 🍃 route ids                                              |
| `Source/Shell/RouteShell/Selection/Active.ts`                                                                    | Resolves `Variant`, `LandRoute`, profile flags, else `Browser`                                  |
| `Source/Function/CSP.ts`                                                                                         | Shared CSP table, builder and pre-built policy                                                  |
| `Source/Function/CSP/Value/ContentSecurityPolicyConfiguration.ts`                                                | The single directive table                                                                      |
| `Source/Function/CSP/Value/ContentSecurityPolicy.ts`                                                             | The pre-built policy value                                                                      |
| `Source/Function/CSP/Function/BuildContentSecurityPolicy.ts`                                                     | Serialises the directive table into a header value                                              |
| `Source/Function/Sky/Bridge.ts`                                                                                  | `sky://` bridge router and renderer host exports                                                |
| `Source/Function/Sky/Bridge/Function/InstallSkyBridge.ts`                                                        | Installs every `sky://` listener once, replays buffered events and owns the cleanup hook        |
| `Source/Function/Sky/Bridge/Function/SelectRendererBridge.ts`                                                    | Selects `TauriBridge`, `gRPCBridge` or `BrowserBridge` from [`Wind`][Wind] 🍃's route transport |
| `Source/Function/Generated/SkyChannels.ts`                                                                       | Generated channel table (185 `sky://` channels)                                                 |
| `@codeeditorland/common/Generated/ProductIdentity.js` (`Element/Common/TypeScript/Generated/ProductIdentity.ts`) | Generated product identity constants (single Common package; no Sky mirror)                     |
| `Source/Function/RestBundle.ts`                                                                                  | Build-time reader, validator and runtime mapper for `land.rest.bundle.v1`                       |
| `Source/Function/Polyfill/Host.ts`                                                                               | Host invoke accessor (`__LAND_HOST__`, falling back to Tauri)                                   |
| `Source/Function/Polyfill/Tauri.ts`                                                                              | Tauri invoke accessors and `MountainIPCInvoke` helpers                                          |
| `Source/Function/Markup/Base.astro`                                                                              | Base document markup                                                                            |
| `Source/Function/Meta.astro`                                                                                     | Shared metadata markup                                                                          |
| `Source/Function/Shared.ts`                                                                                      | `On` and `Bust` build-time helpers                                                              |
| `Source/Function/Debug.ts`                                                                                       | Build-time constants and output validation                                                      |
| `Source/pages/index.astro`                                                                                       | Default entry point; selects the shell and workbench layout                                     |
| `Source/pages/[...Variant].astro`                                                                                | Variant-routed shell page                                                                       |
| `Source/pages/Isolation.astro`                                                                                   | Tauri isolation hook page                                                                       |
| `Source/Shell/Browser.astro`                                                                                     | Browser shell                                                                                   |
| `Source/Shell/BrowserProxy.astro`                                                                                | Browser shell with service proxy                                                                |
| `Source/Shell/Electron.astro`                                                                                    | Electron-compatible shell                                                                       |
| `Source/Shell/Mountain.astro`                                                                                    | Tauri shell                                                                                     |
| `Source/Shell/Node.astro`                                                                                        | Node-hosted shell                                                                               |
| `Source/Shell/Bundled/Browser.astro`                                                                             | Bundled browser shell                                                                           |
| `Source/Shell/Bundled/Electron.astro`                                                                            | Bundled Electron shell                                                                          |
| `Source/Shell/Bundled/Sessions.astro`                                                                            | Bundled sessions shell                                                                          |
| `Source/Shell/Bundled/Workbench.astro`                                                                           | Bundled workbench shell                                                                         |
| `Source/Shell/Mountain/WebviewHost.astro`                                                                        | Tauri webview-host shell                                                                        |
| `Source/Workbench/Browser.astro`                                                                                 | Browser workbench component                                                                     |
| `Source/Workbench/Default.astro`                                                                                 | Base workbench entry                                                                            |
| `Source/Workbench/Mountain.astro`                                                                                | [`Mountain`][Mountain] ⛰️ workbench component                                                   |
| `Source/Workbench/Manifest.astro`                                                                                | Manifest-mode workbench shell                                                                   |
| `Source/Workbench/NLS.astro`                                                                                     | NLS preload                                                                                     |
| `Source/Workbench/TelemetryBridge.astro`                                                                         | Development-only OTLP loader                                                                    |
| `Source/Workbench/BrowserTest.astro`                                                                             | Browser workbench diagnostic page                                                               |
| `Source/Workbench/Boot.ts`                                                                                       | Shared boot helpers for the workbench layouts                                                   |
| `Source/Workbench/BrowserProxy/Layout.astro`                                                                     | Proxy layout                                                                                    |
| `Source/Workbench/BrowserProxy/Workbench.ts`                                                                     | Proxy workbench bootstrap                                                                       |
| `Source/Workbench/BrowserProxy/Services/Proxy.ts`                                                                | [`Mountain`][Mountain] ⛰️ services proxy                                                        |
| `Source/Workbench/Electron/Layout.astro`                                                                         | Electron layout                                                                                 |
| `Source/Workbench/Electron/Bootstrap.ts`                                                                         | Electron startup bootstrap                                                                      |
| `Source/Workbench/Electron/Workbench.ts`                                                                         | Electron workbench loader                                                                       |
| `Source/Workbench/Electron/OTelBridge.ts`                                                                        | OTLP bridge for the Electron shell                                                              |
| `Source/Workbench/Electron/Traceparent/Bridge.ts`                                                                | W3C traceparent parse/build helpers                                                             |
| `Source/Workbench/Electron/Wind/Preload.ts`                                                                      | [`Wind`][Wind] 🍃 preload for the Electron workbench                                            |
| `Source/Workbench/Electron/WorkerBundleImports.astro`                                                            | Bundled worker-script imports                                                                   |
| `Source/Workbench/Bundled/Browser/Layout.astro`                                                                  | Bundled browser layout                                                                          |
| `Source/Workbench/Bundled/Electron/Layout.astro`                                                                 | Bundled Electron layout                                                                         |
| `Source/Workbench/Bundled/Sessions/Layout.astro`                                                                 | Bundled sessions layout                                                                         |
| `Source/Workbench/Bundled/Workbench/Layout.astro`                                                                | Bundled workbench layout                                                                        |
| `Source/Function/Sky/Bridge/Install*.ts`                                                                         | 24 domain installer modules under `Source/Function/Sky/Bridge/`                                 |

---

<a id="sky-bridge"></a>

## [`Sky`][Sky] 🌌 Bridge 🌉

`Source/Function/Sky/Bridge.ts` is the bridge router.
`Source/Function/Sky/Bridge/Function/InstallSkyBridge.ts` installs every
`sky://*` listener once and resolves after the install and replay drain.
Concurrent calls share one in-flight promise. Installation is skipped when
`Disable` is `"true"`, `true` or `"1"` in `import.meta.env`, or `"1"`/`"true"`
in `localStorage`.

The bridge has one owner per channel: a channel already registered in an install
pass is reported and skipped. Each handler is wrapped in a try/catch and
reported to [`Mountain`][Mountain] ⛰️ on failure, and
`Source/Function/Generated/SkyChannels.ts` mirrors every
[`Mountain`][Mountain] ⛰️ `sky://` emit site (185 channels; excluded from CI for
now).

`RendererBridge` is selected from [`Wind`][Wind] 🍃's route transport:
`TauriBridge` by default, `gRPCBridge` for `VinegRPC`/`VinegRPCWeb` routes, and
`BrowserBridge` for a browser route without Tauri or gRPC. `InstallHost()`
installs the selected host once as `globalThis.__LAND_HOST__` and
`globalThis.__LAND_HOST_INVOKE__` before workbench boot. The gRPC bridge reads
the renderer endpoint, token and shell injected by [`Mountain`][Mountain] ⛰️'s
`WindowBuild` (`window.__LAND_GRPC_ENDPOINT__`, `window.__LAND_GRPC_TOKEN__`,
`window.__LAND_GRPC_SHELL__`), or a host object, or the process environment; the
token never comes from the page URL. [`Vine`][Vine] 🌿 gRPC is loopback-only,
token-authenticated and optionally TLS-wrapped. Every [`Mountain`][Mountain] ⛰️
call from the bridge carries a correlation id through `CorrelateInvoke`.

> [`Mountain`][Mountain] ⛰️ relays [Cocoon][Cocoon] 🦋 communication.
> [`Sky`][Sky] 🌌 emits a `sky://` Tauri event; [`Mountain`][Mountain] ⛰️
> forwards it to [Cocoon][Cocoon] 🦋 over [`Vine`][Vine] 🌿 gRPC.
> [Cocoon][Cocoon] 🦋 hosts the vanilla VS Code extension host in one process.

### Bridge Modules

| Module                                                           | Registered channels / responsibility                                                                                                                                                                                                                                                        |
| :--------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Source/Function/Sky/Bridge/InstallBootMarks.ts`                 | Answers `sky://diagnostic/get-boot-marks` with the webview's `performance.mark` entries                                                                                                                                                                                                     |
| `Source/Function/Sky/Bridge/InstallCommands.ts`                  | Routes `sky://command/execute`, `sky://command/register` and `sky://command/unregister` into the workbench command services                                                                                                                                                                 |
| `Source/Function/Sky/Bridge/InstallComments.ts`                  | Comment-state mirror and Comments viewlet bridge: registers bridge controllers, applies thread snapshots, relays `cel:comments:*` events and forwards the active thread                                                                                                                     |
| `Source/Function/Sky/Bridge/InstallDeadChannelListeners.ts`      | Listeners for tree-view create/UI state, configuration, extension lifecycle, security, status bar, terminal pids, debug start/register, workspace trust and window maximize; re-dispatches payloads as `cel:*` DOM events and defers service-backed calls until `__CEL_SERVICES__` is ready |
| `Source/Function/Sky/Bridge/InstallDebug.ts`                     | Relays debug and custom-editor channels to `cel:*` DOM events and wires breakpoints to `IDebugService`                                                                                                                                                                                      |
| `Source/Function/Sky/Bridge/InstallDiagnostics.ts`               | Translates `sky://diagnostics/changed` payloads into `IMarkerService.changeOne` calls                                                                                                                                                                                                       |
| `Source/Function/Sky/Bridge/InstallEditorAndOutput.ts`           | Bridges editor, workspace, window and output channels to workbench commands and output channels                                                                                                                                                                                             |
| `Source/Function/Sky/Bridge/InstallEditorOperations.ts`          | Bridges editor decorations, edits, reveals and editor-state events to [`Mountain`][Mountain] ⛰️ IPC; paints editor insets through the exposed `IWebviewService`                                                                                                                             |
| `Source/Function/Sky/Bridge/InstallFanOut.ts`                    | Generic fan-out for `sky://*` channels that map to a `cel:<prefix>:<action>` DOM `CustomEvent`                                                                                                                                                                                              |
| `Source/Function/Sky/Bridge/InstallInlineCompletions.ts`         | Registers the Monaco inline-completions provider that forwards ghost-text requests and their lifecycle to [`Mountain`][Mountain] ⛰️                                                                                                                                                         |
| `Source/Function/Sky/Bridge/InstallIconThemes.ts`                | Registers the shipped file/product icon theme contributions from the on-disk built-in extensions root when the extension registry contributed none                                                                                                                                          |
| `Source/Function/Sky/Bridge/InstallLanguageFeatures.ts`          | Registers Monaco language-feature providers that forward `language:provide*` and `language:prepare*` requests to [`Mountain`][Mountain] ⛰️ IPC                                                                                                                                              |
| `Source/Function/Sky/Bridge/InstallNotebooks.ts`                 | Notebook lifecycle bridge: registers `sky://notebook/opened`, `sky://notebook/closed` and `sky://notebook/cell-status-bar` as `cel:notebook:*` DOM events; stock `MainThreadNotebook*` owns ext-host notebook flows under native RPC, and the non-native fallback mirrors document changes and kernel/renderer helpers |
| `Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace.ts` | `sky://progress/*`, `sky://terminal/*` and `sky://workspace/*` handlers                                                                                                                                                                                                                     |
| `Source/Function/Sky/Bridge/InstallSimpleRelays.ts`              | One-line DOM relays for the long tail of Mountain-to-Sky channels, including notification, language configuration and file-dialog handling                                                                                                                                                  |
| `Source/Function/Sky/Bridge/InstallStatusbar.ts`                 | Routes the five `sky://statusbar/*` channels into the workbench `IStatusbarService`                                                                                                                                                                                                         |
| `Source/Function/Sky/Bridge/InstallTasksAndDecorations.ts`       | Registers editor decoration create/dispose handlers and the six `sky://output-channel/*` relays                                                                                                                                                                                             |
| `Source/Function/Sky/Bridge/InstallTests.ts`                     | Test-controller lifecycle bridge into `ITestService`, `ITestProfileService` and `ITestResultService`, plus the `sky://test/*` lifecycle relays                                                                                                                                              |
| `Source/Function/Sky/Bridge/InstallTreeView.ts`                  | Two-way tree-view bridge: data provider, selection, expand/collapse, UI state and `sky://tree-view/reveal`                                                                                                                                                                                  |
| `Source/Function/Sky/Bridge/InstallUIRequests.ts`                | Message, QuickPick and InputBox round-trips resolved back over `ResolveUIRequest`                                                                                                                                                                                                           |
| `Source/Function/Sky/Bridge/InstallWebView.ts`                   | Webview panel/view/custom-editor channels, `sky://webview/message`, `sky://webview/dispose` and the serializer channels (`sky://webview/registerSerializer` / `unregisterSerializer`)                                                                                                       |

---

## Shell Variants 🐚

`Source/Shell/RouteShell/Value/Variants.ts` lists the ten names, and
`Source/Shell/Variants.ts` re-exports them as `Variants` through the route-shell
facade:

```ts
const Variants = [
	"Browser",
	"BrowserProxy",
	"Electron",
	"Mountain",
	"Node",
	"Bundled/Browser",
	"Bundled/Electron",
	"Bundled/Sessions",
	"Bundled/Workbench",
	"Mountain/WebviewHost",
] as const;

export default Variants;
```

`Source/Shell/RouteShell/Selection/Active.ts` returns the explicit `Variant` env
value (canonical name or alias), else `LandRoute` (a [`Wind`][Wind] 🍃 route id
or preset resolved through `ResolveRoute`), else the profile flags
([`Mountain`][Mountain] ⛰️, `Electron`, `BrowserProxy`), else `Browser`.

`Source/Shell/RouteShell/Value/ShellTable.ts` maps every variant to its page,
representative [`Wind`][Wind] 🍃 route id, every route id it serves, its
[`Wind`][Wind] 🍃 route `Shape`, its bundled `Boot`/`PackName`, and its
embedder:

| Variant                   | Page                  | [`Wind`][Wind] 🍃 route | Routes served                                                                                 |
| ------------------------- | --------------------- | ----------------------- | --------------------------------------------------------------------------------------------- |
| `Browser`                 | /Browser              | `R1`                    | `R1`, `R15`, `R18`, `R23`, `R40`                                                                     |
| `BrowserProxy`            | /BrowserProxy         | `R8`                    | `R8`                                                                                          |
| `Electron`                | /Electron             | `R7`                    | `R7`                                                                                          |
| [`Mountain`][Mountain] ⛰️ | /Mountain             | `R3`                    | `R2`-`R6`, `R9`-`R12`, `R14`, `R16`-`R17`, `R19`-`R22`, `R24`-`R32`, `R35`-`R50` |
| `Node`                    | /Node                 | `R33`                   | `R13`, `R33`, `R34`                                                                           |
| `Bundled/Browser`         | /Bundled/Browser      | `R40`                   | `R18`, `R23`, `R40`                                                                                  |
| `Bundled/Electron`        | /Bundled/Electron     | `R7`                    | `R7`                                                                                          |
| `Bundled/Sessions`        | /Bundled/Sessions     | `R40`                   | `R40`                                                                                         |
| `Bundled/Workbench`       | /Bundled/Workbench    | `R30`                   | `R5`, `R14`, `R30`, `R31`, `R32`, `R39`                                                       |
| `Mountain/WebviewHost`    | /Mountain/WebviewHost | `R35`                   | `R35`, `R36`, `R37`                                                                           |

`PagesFor()` returns the pages a build emits: the selected variant alone, or for
`LandRoute` the route's shell page plus `Mountain/WebviewHost` for Tauri routes;
`Boot=true` appends every `Bundled/*` page. When `LAND_REST_BUNDLE_MANIFEST` is
set, the bundled pages are never appended.

---

## Content Security Policy 🔒

`Source/Function/CSP.ts` owns the one policy table. `ContentSecurityPolicy` is
imported by `Source/pages/index.astro` and the `Source/Shell/Browser.astro`,
`Source/Shell/BrowserProxy.astro`, `Source/Shell/Electron.astro` and
`Source/Shell/Mountain.astro` pages. There is no per-shell CSP copy.

- `Source/Function/CSP/Value/ContentSecurityPolicyConfiguration.ts` is the
  single directive table.
- `Source/Function/CSP/Function/BuildContentSecurityPolicy.ts` serialises the
  table: `true` emits a bare directive, a non-empty array emits
  `directive value...`, and `false`/`null`/`undefined` directives are omitted.
- `Source/Function/CSP/Value/ContentSecurityPolicy.ts` is the pre-built
  `ContentSecurityPolicy` value.

The policy sets `default-src 'none'`, allows the workbench's own `vscode-file:`,
`vscode-webview:`, `localhost` and `tauri.localhost` sources, permits loopback
connections for the local OTLP collector, and declares the `trusted-types` list
including `WorkerApplication` for the Worker's service-worker script URL policy.
`Test/ContentSecurityPolicy.test.ts` checks that every shell page uses the
shared value.

---

## Route Mapping 🧭

[`Sky`][Sky] 🌌 does not keep a generated `SurfaceTable` or `Module` registry.
`Source/Shell/RouteShell.ts` maps each shell variant to a row in
`Source/Shell/RouteShell/Value/ShellTable.ts`; every row reads its `Shape` from
[`Wind`][Wind] 🍃's `RouteCatalog` (exported by `@codeeditorland/wind`) and
derives:

- the workbench layout kind
  (`Source/Shell/RouteShell/Derive/WorkbenchTypeOf.ts`),
- the embedder identifier (`Source/Shell/RouteShell/Derive/EmbedderOf.ts`:
  `desktop` for `Electron`/`Tauri` shells, else `browser`),
- the bundled pack (`Source/Shell/RouteShell/Derive/BundledVariantFor.ts` and
  `Source/Shell/RouteShell/Derive/PackForRoute.ts`),
- the pages a build emits (`Source/Shell/RouteShell/Selection/PagesFor.ts`),
- the [`Sky`][Sky] 🌌 shell for a [`Wind`][Wind] 🍃 route
  (`Source/Shell/RouteShell/Derive/ShellForRoute.ts`: `Node` for a Node route,
  `Electron` for an Electron route, [`Mountain`][Mountain] ⛰️ for a Tauri route,
  `BrowserProxy` when `Workbench` is [`Sky`][Sky] 🌌, else `Browser`).

[`Wind`][Wind] 🍃's Route catalog is the single source of route ids (`R1`-`R50`)
and presets; [`Sky`][Sky] 🌌 reads it through `@codeeditorland/wind` and never
copies it. `Source/Function/RestBundle.ts` is the build-time reader for the
`land.rest.bundle.v1` manifest: `schema` must be `land.rest.bundle.v1`, `mode`
is `bundled` or `modules`, and `variant` is `electron`, `browser`, `sessions` or
`workbench`. In manifest mode `Source/Workbench/Manifest.astro` imports the
workbench entry at runtime from `manifest.base + manifest.entry`, and
`CopyRestBundle` verifies and copies the declared files into
`Target/RestBundle/<variant>/`.

---

## Telemetry 📡

Telemetry is OTLP only and development-opt-in.
`Source/Workbench/TelemetryBridge.astro` imports
`Source/Workbench/Electron/OTelBridge.ts` only when `import.meta.env.DEV` is
true.

- `Source/Workbench/Electron/OTelBridge.ts` observes buffered `land:*` `mark`
  and `measure` performance entries, turns each into a span with a random
  16-hex-character span id and one 32-hex-character trace id per page, and POSTs
  one `resourceSpans` payload to the collector's /v1/traces endpoint. Span
  timestamps are Unix-epoch nanoseconds; status code is `2` when the span name
  contains `error`, else `1`.
- The bridge flushes every 2000 ms while spans are pending and on
  `visibilitychange` to `hidden`. It requires `import.meta.env.DEV` and both
  `Capture` and `Emit` to be `"true"` (code default `"false"`); the collector
  base defaults to `http://127.0.0.1:4318` under Tauri (POSTing to
  `<base>/v1/traces`) and the plain browser posts to same-origin `/v1/traces`. A
  failed send marks the collector unavailable for the rest of the page life.
- `Source/Workbench/Electron/Traceparent/Bridge.ts` parses and builds W3C
  traceparent headers in development; `Parse` accepts only version `00`, a
  32-hex-character trace id and a 16-hex-character span id.
- `Source/Workbench/Boot/Function/AdvanceWorkbenchLifecycle.ts` and
  `Source/Workbench/Boot/Function/InstallWorkbenchSkyBridge.ts` emit `land:*`
  marks for lifecycle and bridge installation.
- Land's shared telemetry environment sets `Capture=false` and `Emit=false`;
  telemetry stays off unless explicitly opted in.

---

## Build 🏗️

- `pnpm Run` runs `sh Source/Run.sh`: it sources the shared [`Rest`][Rest] ⛱️
  binary resolver, resolves the [`Rest`][Rest] ⛱️ binary, evaluates
  `Rest Provider` output, then runs `astro dev --host`.
- `pnpm prepublishOnly` runs `sh Source/prepublishOnly.sh`, which resolves the
  workspace [`Maintain`][Maintain] 💪🏻 binary (debug then release, accepting the
  `.exe` suffix, with `MaintainBinary` overriding) and invokes
  `Maintain Pages --Variant "${Variant:-}"`.
- `Source/Run.sh` and `Source/prepublishOnly.sh` are [`Sky`][Sky] 🌌's own
  scripts; [`Maintain`][Maintain] 💪🏻 owns the build/update/format CLI.
- `astro.config.ts` builds to `Target` as a static site on port 9999. `Pack`
  selects bundled-workbench inputs from `Source/Workbench/Bundled/*/Entry.ts`;
  `LAND_REST_BUNDLE_MANIFEST` switches to manifest mode; `Variant` and
  `LandRoute` are canonicalised and validated at config load.
- `pnpm test` runs `vitest --run`; `pnpm type-check` runs
  `tsc --noEmit -p tsconfig.check.json`.

---

## Integration Points 🔌

| Connecting Element          | Direction                     | Mechanism                    | Description                                                                                     |
| :-------------------------- | :---------------------------- | :--------------------------- | :---------------------------------------------------------------------------------------------- |
| [**Wind**][Wind] 🍃         | Inbound                       | Direct import                | [`Sky`][Sky] 🌌 consumes [`Wind`][Wind]'s route catalog, transport selection and route services |
| [**Mountain**][Mountain] ⛰️ | Bidirectional                 | Tauri IPC/events or gRPC     | Commands via `MountainIPCInvoke`; updates as `sky://` events; gRPC on `VinegRPC` routes         |
| [**Rest**][Rest] ⛱️         | Inbound                       | Compiled package + manifest  | Workbench tree loaded from `@codeeditorland/rest`; manifest mode uses `land.rest.bundle.v1`     |
| [**Cocoon**][Cocoon] 🦋     | Via [`Mountain`][Mountain] ⛰️ | [`Vine`][Vine] 🌿 gRPC relay | Single-process Node extension host                                                              |
| [**Worker**][Worker] 🍩     | Inbound                       | Web Worker API               | Service worker scripts from `@codeeditorland/worker`                                            |

---

## Configuration ⚙️

| Variable                    | Default                 | Description                                                                                 |
| :-------------------------- | :---------------------- | :------------------------------------------------------------------------------------------ |
| `Variant`                   | unset                   | Explicit shell variant (canonical name or alias)                                            |
| `LandRoute`                 | unset                   | [`Wind`][Wind] 🍃 route id (`R30`) or preset                                                |
| [`Mountain`][Mountain] ⛰️   | unset                   | `true` selects the [`Mountain`][Mountain] shell                                             |
| `Electron`                  | unset                   | `true` selects the Electron shell                                                           |
| `BrowserProxy`              | unset                   | `true` selects the BrowserProxy shell                                                       |
| `Pack`                      | empty                   | Space-separated bundled-workbench packs (`browser`, `electron`, `sessions`, `workbench`)    |
| `Boot`                      | unset                   | `true` emits every `Bundled/*` page                                                         |
| `Bundle`                    | unset                   | `true` imports worker scripts from the package instead of `/Worker/*.js`                    |
| `LAND_REST_BUNDLE_MANIFEST` | unset                   | Path to the [`Rest`][Rest] ⛱️ workbench bundle manifest; switches to manifest mode          |
| `Disable`                   | unset                   | `true`/`1` skips `SkyBridge` and Land customisations                                        |
| `Capture`                   | `false`                 | Master telemetry switch; the OTLP bridge requires `"true"`                                  |
| `Emit`                      | `false`                 | OTLP emit switch; requires `"true"`                                                         |
| `Pipe`                      | `http://127.0.0.1:4318` | OTLP/HTTP collector base URL                                                                |
| `Render`                    | unset                   | `"false"` skips the [`Wind`][Wind] 🍃 bootstrap in `Source/Workbench/Electron/Bootstrap.ts` |
| `Smoke`                     | unset                   | `1`/`true` opens the smoke-test catalog                                                     |
| `HOST`                      | `http://localhost:9999` | Development server host (when `__DEV__` is true)                                            |
| `__DEV__`                   | unset                   | `true` enables development mode (`On`)                                                      |

---

## Related Documentation 📖

- [Architecture.md][Architecture] - layer map, shell variants, CSP, route
  mapping and build
- [Wind][WindArchitecture] 🍃 - route catalog and UI services owner
- [Rest][RestArchitecture] ⛱️ - compiled workbench tree owner
- [Cocoon][CocoonArchitecture] 🦋 - single-process Node extension host
- [Worker][WorkerArchitecture] 🍩 - service worker
- [Mountain][MountainArchitecture] ⛰️ - native host and event relay
- [Polyfills][Polyfills] - workbench compatibility layer

---

**Project Maintainers:** Source Open
([Source/Open@Editor.Land](mailto:Source/Open@Editor.Land)) |
[GitHub Repository](https://github.com/CodeEditorLand/Sky) |
[Report an Issue](https://github.com/CodeEditorLand/Sky/issues)

---

## Reference Links 🔗

[Air]:
	https://github.com/CodeEditorLand/Air/blob/Current/Documentation/GitHub/README.md
[Architecture]:
	https://github.com/CodeEditorLand/Sky/blob/Current/Documentation/GitHub/Architecture.md
[Cache]:
	https://github.com/CodeEditorLand/Cache/blob/Current/Documentation/GitHub/README.md
[Cocoon]:
	https://github.com/CodeEditorLand/Cocoon/blob/Current/Documentation/GitHub/README.md
[CocoonArchitecture]:
	https://github.com/CodeEditorLand/Cocoon/blob/Current/Documentation/GitHub/Architecture.md
[Common]:
	https://github.com/CodeEditorLand/Common/blob/Current/Documentation/GitHub/README.md
[Echo]:
	https://github.com/CodeEditorLand/Echo/blob/Current/Documentation/GitHub/README.md
[Editor]: https://github.com/DependencyCodeEditorLand/Editor
[Exchange]:
	https://github.com/CodeEditorLand/Exchange/blob/Current/Documentation/GitHub/README.md
[Grove]:
	https://github.com/CodeEditorLand/Grove/blob/Current/Documentation/GitHub/README.md
[Land]: https://github.com/CodeEditorLand/Land
[Maintain]:
	https://github.com/CodeEditorLand/Maintain/blob/Current/Documentation/GitHub/README.md
[Mist]:
	https://github.com/CodeEditorLand/Mist/blob/Current/Documentation/GitHub/README.md
[Mountain]:
	https://github.com/CodeEditorLand/Mountain/blob/Current/Documentation/GitHub/README.md
[MountainArchitecture]:
	https://github.com/CodeEditorLand/Mountain/blob/Current/Documentation/GitHub/Architecture.md
[Polyfills]:
	https://github.com/CodeEditorLand/Land/blob/Current/Documentation/GitHub/Polyfills.md
[Rest]:
	https://github.com/CodeEditorLand/Rest/blob/Current/Documentation/GitHub/README.md
[RestArchitecture]:
	https://github.com/CodeEditorLand/Rest/blob/Current/Documentation/GitHub/Architecture.md
[SideCar]:
	https://github.com/CodeEditorLand/SideCar/blob/Current/Documentation/GitHub/README.md
[Sky]:
	https://github.com/CodeEditorLand/Sky/blob/Current/Documentation/GitHub/README.md
[Vine]:
	https://github.com/CodeEditorLand/Vine/blob/Current/Documentation/GitHub/README.md
[Water]: https://github.com/CodeEditorLand/Water
[Wind]:
	https://github.com/CodeEditorLand/Wind/blob/Current/Documentation/GitHub/README.md
[WindArchitecture]:
	https://github.com/CodeEditorLand/Wind/blob/Current/Documentation/GitHub/Architecture.md
[Worker]:
	https://github.com/CodeEditorLand/Worker/blob/Current/Documentation/GitHub/README.md
[WorkerArchitecture]:
	https://github.com/CodeEditorLand/Worker/blob/Current/Documentation/GitHub/Architecture.md
