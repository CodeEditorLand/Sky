# Sky - Deep Dive

Sky is the UI shell and bridge layer of the Land ecosystem. It renders the
editor interface inside the Tauri webview with Astro, consumes Wind's services
and route catalog, loads Rest's compiled workbench tree, and routes `sky://`
events through `SkyBridge`.

---

## Architecture

Sky has three tiers: pages and shells that define webview entry points,
workbench components that compose the editor layout, and function modules that
provide CSP, bridging, polyfills, and generated channel data.

```mermaid
graph TB
    subgraph "Sky - UI Shell Layer"
        Pages["pages/<br/>index / [...Variant] / Isolation"]
        Shells["Shell/Variants.ts<br/>10 shells"]
        Workbenches["Workbench Components<br/>Browser / Default / Mountain / Electron / BrowserProxy"]
        Functions["Function/<br/>CSP \ Sky/Bridge \ Polyfill \ Generated \ Markup"]
    end

    subgraph "Wind - UI Services"
        WindServices["Wind services"]
        RouteCatalog["Configuration/RouteCatalog.ts"]
        TauriIntegrations["Tauri IPC integrations"]
    end

    subgraph "Mountain - Rust Backend"
        TauriEvents["Tauri event system"]
        MountainCore["Mountain core"]
    end

    Pages --> Shells
    Shells --> Workbenches
    Workbenches --> Functions
    Functions --> WindServices
    RouteCatalog --> WindServices
    WindServices --> TauriIntegrations
    TauriIntegrations --> TauriEvents
    TauriEvents --> MountainCore
```

---

## Key Modules

| Path                                                               | Description                                          |
| :----------------------------------------------------------------- | :--------------------------------------------------- |
| `Source/Shell/Variants.ts`                                         | Declares the 10 shell names and `Active()` selection |
| `Source/Function/CSP.ts`                                           | Shared CSP table and pre-built policy                |
| `Source/pages/index.astro`                                         | Default entry point                                  |
| `Source/pages/[...Variant].astro`                                  | Variant-routed shell page                            |
| `Source/pages/Isolation.astro`                                     | Isolation page                                       |
| `Source/Shell/Browser.astro`                                       | Browser shell                                        |
| `Source/Shell/BrowserProxy.astro`                                  | Browser shell with service proxy                     |
| `Source/Shell/Electron.astro`                                      | Electron-compatible shell                            |
| `Source/Shell/Mountain.astro`                                      | Production Tauri shell                               |
| `Source/Shell/Node.astro`                                          | Node-hosted shell                                    |
| `Source/Shell/Bundled/{Browser,Electron,Sessions,Workbench}.astro` | Bundled shells                                       |
| `Source/Shell/Mountain/WebviewHost.astro`                          | Tauri webview-host shell                             |
| `Source/Workbench/Browser.astro`                                   | Browser workbench component                          |
| `Source/Workbench/Default.astro`                                   | Base workbench component                             |
| `Source/Workbench/Mountain.astro`                                  | Mountain workbench component                         |
| `Source/Workbench/BrowserProxy/Layout.astro`                       | Proxy layout                                         |
| `Source/Workbench/BrowserProxy/Workbench.ts`                       | Proxy workbench bootstrap                            |
| `Source/Workbench/Electron/Layout.astro`                           | Electron layout                                      |
| `Source/Workbench/Electron/Polyfills.ts`                           | Electron compatibility layer                         |
| `Source/Workbench/Electron/OTELBridge.ts`                          | OTLP bridge for the Electron shell                   |
| `Source/Function/Sky/Bridge.ts`                                    | `sky://` bridge installer                            |
| `Source/Function/Polyfill/{Claim,Tauri,Telemetry}.ts`              | Runtime polyfills                                    |
| `Source/Function/Generated/{ProductIdentity,SkyChannels}.ts`       | Generated identity/channel tables                    |
| `Source/Function/Markup/Base.astro`, `Meta.astro`, `Shared.ts`     | Markup and shared helpers                            |

---

## Sky Bridge

`Source/Function/Sky/Bridge.ts` installs every `sky://*` listener once and
resolves after the install and replay drain. Concurrent calls share one
in-flight promise. Installation is skipped when `Disable` is `true`, `1`, or
equivalent in `import.meta.env`, or `1`/`true` in `localStorage`.

> Mountain relays Cocoon communication. Sky emits a `sky://` Tauri event;
> Mountain forwards it to Cocoon over Vine gRPC. Cocoon hosts the vanilla VS
> Code extension host in one process.

### Bridge Modules

| Module                                | Registered channels / responsibility                                                                                                                                                  |
| :------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `InstallBootMarks.ts`                 | `sky://diagnostic/get-boot-marks` -> `diagnostic:bootMarksResponse`                                                                                                                   |
| `InstallCommands.ts`                  | `sky://command/execute`, `sky://command/register`, `sky://command/unregister`                                                                                                         |
| `InstallDeadChannelListeners.ts`      | Handlers for channels that previously had no listener (configuration, extension lifecycle, security, status bar, terminal pids, tree-view UI state, workspace trust, window maximize) |
| `InstallDebug.ts`                     | `sky://debug/*` session, console, DAP, and breakpoint channels                                                                                                                        |
| `InstallDiagnostics.ts`               | Diagnostic and smoke-test channels                                                                                                                                                    |
| `InstallEditorAndOutput.ts`           | `sky://workspace/applyEdit`, save channels, output-channel channels (`create`, `append`, `clear`, `replace`, `show`, `hide`, `dispose`)                                               |
| `InstallEditorOperations.ts`          | Monaco content changes debounced to Mountain/Cocoon; `sky://editor/apply-text-edits`                                                                                                  |
| `InstallFanOut.ts`                    | Multi-subscriber fan-out for high-frequency events; applies `sky://output/reveal` and `sky://theme/change`                                                                            |
| `InstallInlineCompletions.ts`         | Inline completion provider and IPC trigger                                                                                                                                            |
| `InstallLanguageFeatures.ts`          | Wildcard Monaco language-feature providers forwarding `language:provide*` / `language:prepare*` (including the six newer channels)                                                    |
| `InstallProgressTerminalWorkspace.ts` | `sky://progress/*`, `sky://terminal/*`, `sky://workspace/*`                                                                                                                           |
| `InstallScm.ts`                       | `sky://scm/register`, `sky://scm/provider/changed`                                                                                                                                    |
| `InstallSearch.ts`                    | `sky://search/*`                                                                                                                                                                      |
| `InstallSimpleRelays.ts`              | DOM-event re-dispatchers and `sky://language/configure`                                                                                                                               |
| `InstallStatusbar.ts`                 | `sky://statusbar/*`                                                                                                                                                                   |
| `InstallTasksAndDecorations.ts`       | Task and decoration relays; refreshes the `IDecorationsService` provider on `sky://decorations/changed`                                                                               |
| `InstallTests.ts`                     | `sky://tests/*` controller/run/profile/diff bridge into `ITestService` / `ITestProfileService` / `ITestResultService`; coverage is a DOM relay                                        |
| `InstallTreeView.ts`                  | Tree-view selection/expand/collapse and `sky://tree-view/reveal`                                                                                                                      |
| `InstallUIRequests.ts`                | Message/QuickPick/InputBox round-trips                                                                                                                                                |
| `InstallWebView.ts`                   | Webview panel/view/custom-editor channels, `sky://webview/message`, `sky://webview/dispose`, and serializer channels (`sky://webview/registerSerializer` / `unregisterSerializer`)    |

---

## Shell Variants

`Source/Shell/Variants.ts` is the single list:

```ts
export const Variants = [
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
```

`Active()` returns the explicit `Variant` env value, else the profile flag
(`Mountain`, `Electron`, `BrowserProxy`), else `Browser`.

---

## Content Security Policy

`Source/Function/CSP.ts` owns the one policy table. `ContentSecurityPolicy` is
imported by `pages/index.astro` and every shell page. The policy omits PostHog
hosts; there is no per-shell CSP copy.

---

## Wind SurfaceTable

Wind dropped its generated surface tree: `SurfaceTree::Elements()` is empty, so
`Water Emit` no longer writes `Wind/Configuration/Generated/SurfaceTable.ts` or
`Module.ts`. Sky resolves its workbench surface locally and does not keep a
local copy.

---

## Telemetry

Telemetry is OTLP only and dev opt-in. `Function/Polyfill/Telemetry.ts` and
`Workbench/Electron/OTELBridge.ts` forward spans; PostHog is decommissioned.

---

## Build

- `pnpm Run` runs `astro dev --host`.
- `pnpm prepublishOnly` runs `sh Source/prepublishOnly.sh`, which resolves the
  workspace `Maintain` binary (or `MaintainBinary`) and invokes its `Pages` verb
  with the selected `Variant`.

---

## Integration Points

| Connecting Element | Direction     | Mechanism          | Description                                           |
| :----------------- | :------------ | :----------------- | :---------------------------------------------------- |
| **Wind**           | Inbound       | Direct import      | Sky consumes Wind services and the route catalog      |
| **Mountain**       | Bidirectional | Tauri IPC + Events | Commands via Tauri invoke; updates as `sky://` events |
| **Rest**           | Inbound       | Compiled package   | Workbench tree loaded from Rest                       |
| **Cocoon**         | Via Mountain  | Vine gRPC relay    | Single-process Node extension host                    |
| **Worker**         | Inbound       | Web Worker API     | Background workers from `@codeeditorland/worker`      |

---

## Configuration

| Variable       | Default      | Description                           |
| :------------- | :----------- | :------------------------------------ |
| `Variant`      | unset        | Explicit shell variant                |
| `Mountain`     | unset        | `true` selects the Mountain shell     |
| `Electron`     | unset        | `true` selects the Electron shell     |
| `BrowserProxy` | unset        | `true` selects the BrowserProxy shell |
| `Browser`      | unset        | `true` selects the Browser shell      |
| `NODE_ENV`     | `production` | Controls source maps and debug output |

---

**Project Maintainers:** Source Open
([Source/Open@Editor.Land](mailto:Source/Open@Editor.Land)) |
[GitHub Repository](https://github.com/CodeEditorLand/Sky) |
[Report an Issue](https://github.com/CodeEditorLand/Sky/issues)
