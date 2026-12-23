# Sky: UI Shell and Bridge Layer

`Sky` is the UI shell layer of `Land`.

- `Sky` is built with `Astro` and renders inside the `Tauri` webview.
- It provides ten shell variants from one shared variant table.
- Every shell uses the shared `Source/Function/CSP.ts` policy.
- It loads the workbench from Rest's compiled tree (`@codeeditorland/rest`).
- It routes `sky://` events through `Source/Function/Sky/Bridge.ts`.

---

## Table of Contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Shell Variants](#shell-variants)
4. [Pages and Workbench](#pages-and-workbench)
5. [SkyBridge](#skybridge)
6. [Content Security Policy](#content-security-policy)
7. [Wind SurfaceTable](#wind-surfacetable)
8. [Build](#build)
9. [Related Documentation](#related-documentation)

---

```mermaid
graph TB
    subgraph Sky["Sky UI Shell Layer"]
        PAGES["pages/index.astro + [...Variant].astro"]
        VARIANTS["Shell/Variants.ts<br/>10 shells"]
        SHELLS["Shell/*.astro<br/>Browser, BrowserProxy, Electron,<br/>Mountain, Node, Bundled/*,<br/>Mountain/WebviewHost"]
        WB["Workbench/*<br/>Browser, Default, Mountain, Electron"]
        BRIDGE["Function/Sky/Bridge.ts<br/>sky:// routing"]
        CSP["Function/CSP.ts<br/>shared policy"]
        PAGES --> VARIANTS
        VARIANTS --> SHELLS
        SHELLS --> WB
        SHELLS --> CSP
        WB --> BRIDGE
    end
    WIND["Wind<br/>services + route catalog"] --> WB
    REST["Rest compiled tree"] --> WB
    MOUNTAIN["Mountain<br/>Tauri events"] -->|"sky:// events"| BRIDGE
    BRIDGE -->|"channel dispatch"| WORKBENCH["VS Code Workbench"]
```

---

## Overview

`Sky` presents the `Land` editor to the user.

- Astro composes pages and shells.
- `Source/Shell/Variants.ts` is the single list of shell variants.
- `Source/Function/CSP.ts` is the single CSP table shared by every shell.
- Wind no longer generates a `SurfaceTable`/`Module` registry; Sky resolves its
  workbench surface locally.
- `SkyBridge` translates `sky://` Tauri events into workbench actions.

| Attribute    | Value                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Language     | `TypeScript` (`Astro` 7, `Vite` 8)                                                                                  |
| Framework    | `Astro` + `Vite`                                                                                                    |
| Shells       | 10 variants in `Source/Shell/Variants.ts`                                                                           |
| CSP          | Shared `Source/Function/CSP.ts`                                                                                     |
| Dependencies | `@codeeditorland/wind`, `@codeeditorland/rest`, `@codeeditorland/common`, `@codeeditorland/worker`, `astro`, `vite` |
| Consumes     | `Wind` (services, route catalog), `Rest` (compiled workbench), `Worker`                                              |

---

## Architecture

```text
Source/
+-- pages/
|   +-- index.astro
|   +-- [...Variant].astro
|   +-- Isolation.astro
+-- Shell/
|   +-- Variants.ts                ten shell names + Active()
|   +-- Browser.astro
|   +-- BrowserProxy.astro
|   +-- Electron.astro
|   +-- Mountain.astro
|   +-- Node.astro
|   +-- Bundled/{Browser,Electron,Sessions,Workbench}.astro
|   +-- Mountain/WebviewHost.astro
+-- Workbench/
|   +-- Browser.astro, Default.astro, Mountain.astro
|   +-- BrowserProxy/{Layout.astro,Workbench.ts}
|   +-- Electron/{Layout.astro,Bootstrap.ts,Polyfills.ts,Workbench.ts,OTELBridge.ts,WorkerBundleImports.astro}
|   +-- NLS.astro, TelemetryBridge.astro, BrowserTest.astro
+-- Function/
|   +-- CSP.ts                     shared Content-Security-Policy
|   +-- Sky/Bridge.ts              sky:// bridge
|   +-- Polyfill/{Claim,Tauri,Telemetry}.ts
|   +-- Generated/{ProductIdentity,SkyChannels}.ts
|   +-- Markup/Base.astro, Meta.astro, Shared.ts, Debug.ts
+-- astro.config.ts
```

### Module Map

| Path                                       | Purpose                                                           |
| ------------------------------------------ | ----------------------------------------------------------------- |
| `Source/Shell/Variants.ts`                 | Declares the 10 shell names and resolves the active variant       |
| `Source/Function/CSP.ts`                   | Builds the single CSP shared by `index.astro` and all shell pages |
| `Source/Function/Sky/Bridge.ts`            | Installs `sky://` listeners and routes them to workbench APIs     |
| `Source/Function/Polyfill/Telemetry.ts`    | OTLP-only telemetry bridge                                        |
| `Source/Workbench/Electron/OTELBridge.ts`  | Electron-shell OTLP bridge                                        |
| `Source/Workbench/Electron/Polyfills.ts`   | Electron compatibility layer for the webview                      |
| `Source/pages/[...Variant].astro`          | Renders a shell selected by variant                               |
| `Source/Function/Generated/SkyChannels.ts` | Generated channel table consumed by the bridge                    |

---

## Shell Variants

`Source/Shell/Variants.ts` is the authoritative list:

| Variant                | Purpose                          |
| ---------------------- | -------------------------------- |
| `Browser`              | Browser shell                    |
| `BrowserProxy`         | Browser shell with service proxy |
| `Electron`             | Electron-compatible shell        |
| `Mountain`             | Production Tauri shell           |
| `Node`                 | Node-hosted shell                |
| `Bundled/Browser`      | Pre-bundled browser shell        |
| `Bundled/Electron`     | Pre-bundled Electron shell       |
| `Bundled/Sessions`     | Pre-bundled sessions shell       |
| `Bundled/Workbench`    | Pre-bundled workbench shell      |
| `Mountain/WebviewHost` | Tauri webview-host shell         |

`Active()` returns the explicit `Variant` env value, else the profile flag
(`Mountain`, `Electron`, `BrowserProxy`), else `Browser`.

---

## Pages and Workbench

`Source/pages/index.astro` and `Source/pages/[...Variant].astro` select the
active shell. Each shell composes a workbench component from `Source/Workbench/`
and imports the shared CSP table.

- `Workbench/Default.astro` is the base workbench.
- `Workbench/Browser.astro` and `Workbench/Mountain.astro` are the browser and
  Tauri workbench compositions.
- `Workbench/Electron/` carries the Electron compatibility path, OTLP bridge,
  and worker bundle imports.
- `Workbench/BrowserProxy/` carries the proxy layout and workbench bootstrap.

---

## SkyBridge

`Source/Function/Sky/Bridge.ts` installs every `sky://*` listener once and
resolves after the install and replay drain. Concurrent calls share one
in-flight promise. Installation is skipped when `Disable` is set in
`import.meta.env` or `localStorage`.

Bridge modules register related channel groups (boot marks, commands, dead
channels, debug, diagnostics, editor/output, editor operations, fan-out,
inline completions, language features, progress/terminal/workspace, SCM,
search, simple relays, status bar, tasks/decorations, tests, tree view, UI
requests, webviews including the serializer channels).

> [!NOTE]
>
> Mountain relays Cocoon communication. Sky emits a `sky://` Tauri event;
> Mountain forwards it to the single-process Cocoon host over Vine gRPC.

---

## Content Security Policy

`Source/Function/CSP.ts` exports `ContentSecurityPolicyConfiguration` and the
pre-built `ContentSecurityPolicy` value. `index.astro` and every shell page use
that one value; there is no per-shell duplicate. The policy omits PostHog hosts
and allows only the workbench/development sources each shell needs.

---

## Wind SurfaceTable

Wind dropped its generated surface tree: `SurfaceTree::Elements()` is empty, so
`Water Emit` no longer writes `Wind/Configuration/Generated/SurfaceTable.ts` or
`Module.ts`. Sky resolves its workbench surface locally and does not keep a
local `SurfaceTable` copy.

---

## Build

- `pnpm Run` runs `astro dev --host`.
- `pnpm prepublishOnly` runs `sh Source/prepublishOnly.sh`, which resolves the
  workspace `Maintain` binary (or `MaintainBinary`) and invokes its `Pages`
  verb with the selected `Variant`.
- Telemetry is OTLP only and dev opt-in; PostHog is decommissioned.

---

## Related Documentation

- [Wind](https://github.com/CodeEditorLand/Wind/tree/Current/Documentation/GitHub/Architecture.md) -
  UI services and route-catalog owner
- [Rest](https://github.com/CodeEditorLand/Rest/tree/Current/Documentation/GitHub/Architecture.md) -
  compiled workbench tree owner
- [Cocoon](https://github.com/CodeEditorLand/Cocoon/tree/Current/Documentation/GitHub/Architecture.md) -
  single-process Node extension host
- [Worker](https://github.com/CodeEditorLand/Worker/tree/Current/Documentation/GitHub/Architecture.md) -
  service worker
- [Mountain](https://github.com/CodeEditorLand/Mountain/tree/Current/Documentation/GitHub/Architecture.md) -
  native host and event relay
- [Polyfills](https://github.com/CodeEditorLand/Land/tree/Current/Documentation/GitHub/Polyfills.md) -
  workbench compatibility layer

---

**Project Maintainers:** Source Open
([Source/Open@Editor.Land](mailto:Source/Open@Editor.Land)) |
[GitHub Repository](https://github.com/CodeEditorLand/Sky) |
[Report an Issue](https://github.com/CodeEditorLand/Sky/issues)
