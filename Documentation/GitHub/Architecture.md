# [Sky][Sky] 🌌: UI Shell and Bridge Layer

[`Sky`][Sky] 🌌 is the UI shell and bridge layer of [`Land`][Land] 🏞️.

- [`Sky`][Sky] 🌌 is built with `Astro` and renders inside the `Tauri` webview.
- It provides ten shell variants from one shared route table.
- The shell pages use the shared `Source/Function/CSP.ts` policy.
- It loads the workbench from [Rest][Rest] ⛱️'s compiled tree
  (`@codeeditorland/rest`).
- It routes `sky://` events through `Source/Function/Sky/Bridge.ts`; the
  generated `Source/Function/Generated/SkyChannels.ts` catalog holds 182
  channels.

---

## Table of Contents 📑

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Shell Variants](#shell-variants)
4. [Pages and Workbench](#pages-and-workbench)
5. [SkyBridge](#skybridge)
6. [Content Security Policy](#content-security-policy)
7. [Route Mapping](#route-mapping)
8. [Build](#build)
9. [Related Documentation](#related-documentation)

---

```mermaid
graph TB
    subgraph Sky["Sky UI Shell Layer"]
        PAGES["pages/index.astro + [...Variant].astro"]
        ROUTE["Shell/RouteShell.ts<br/>10 shell rows over Wind routes"]
        SHELLS["Shell/*.astro<br/>Browser, BrowserProxy, Electron,<br/>Mountain, Node, Bundled/*,<br/>Mountain/WebviewHost"]
        WB["Workbench/*<br/>Browser, Default, Mountain, Electron,<br/>BrowserProxy, Bundled/*, Manifest"]
        BRIDGE["Function/Sky/Bridge.ts<br/>sky:// routing"]
        CSP["Function/CSP.ts<br/>shared policy"]
        PAGES --> ROUTE
        ROUTE --> SHELLS
        SHELLS --> WB
        SHELLS --> CSP
        WB --> BRIDGE
    end
    WIND["Wind<br/>route catalog + services"] --> ROUTE
    REST["Rest compiled tree"] --> WB
    MOUNTAIN["Mountain<br/>Tauri events / gRPC"] -->|"sky:// events"| BRIDGE
    BRIDGE -->|"channel dispatch"| WORKBENCH["VS Code Workbench"]
```

---

## Overview 📋

[`Sky`][Sky] 🌌 presents the [`Land`][Land] 🏞️ editor to the user.

- Astro composes pages and shells.
- `Source/Shell/Variants.ts` is the facade over `Source/Shell/RouteShell.ts`,
  which maps ten shell variants onto [Wind][Wind] 🍃's single Route catalog.
- `Source/Function/CSP.ts` is the single CSP entry point shared by every shell
  page.
- [Sky][Sky] 🌌 derives its workbench layout, embedder and bundled pack from the
  selected shell row's [Wind][Wind] 🍃 route shape.
- `SkyBridge` translates `sky://` Tauri and gRPC events into workbench actions.

| Attribute    | Value                                                                                                                               |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Language     | `TypeScript` (`Astro` 7.5, `Vite` 8.4)                                                                                              |
| Framework    | `Astro` + `Vite`                                                                                                                    |
| Shells       | 10 variants in `Source/Shell/RouteShell/Value/Variants.ts`                                                                          |
| CSP          | Shared `Source/Function/CSP.ts`                                                                                                     |
| Channels     | 182 `sky://` channels in `Source/Function/Generated/SkyChannels.ts`                                                                 |
| Dependencies | `@codeeditorland/wind`, `@codeeditorland/rest`, `@codeeditorland/common`, `@codeeditorland/worker`, `astro`, `vite`                 |
| Consumes     | [`Wind`][Wind] 🍃 (route catalog, services), [`Rest`][Rest] ⛱️ (compiled workbench), [`Worker`][Worker] 🍩 (service worker scripts) |

---

## Architecture 🏗️

```text
Source/
+-- pages/
|   +-- index.astro
|   +-- [...Variant].astro
|   +-- Isolation.astro
+-- Shell/
|   +-- Variants.ts                facade over RouteShell
|   +-- RouteShell.ts              shell table + route selection
|   +-- RouteShell/
|   |   +-- Value/{Variants,ShellTable,BundledPages}.ts
|   |   +-- Selection/{Active,Canonical,PagesFor,PackList,BundleOn,RestBundleOn}.ts
|   |   +-- Derive/{ShellForRoute,WorkbenchTypeOf,EmbedderOf,BundledVariantFor,LayoutOfShape,PackForRoute,RouteOfShell,RoutesServedBy,BridgeOf,ValidateShellRow}.ts
|   |   +-- Type/{Variant,ShellRow,WorkbenchType,Embedder,PackName}.ts
|   +-- Browser.astro, BrowserProxy.astro, Electron.astro, Mountain.astro, Node.astro
|   +-- Node.ts, Node/{Value,Type}/NodeShell.ts
|   +-- Bundled/{Browser,Electron,Sessions,Workbench}.astro
|   +-- Mountain/WebviewHost.astro
+-- Workbench/
|   +-- Browser.astro, Default.astro, Mountain.astro
|   +-- Manifest.astro, NLS.astro, TelemetryBridge.astro, BrowserTest.astro
|   +-- Boot.ts
|   +-- Boot/{Function,Type}/*
|   +-- BrowserProxy/{Layout.astro,Workbench.ts,Services/Proxy.ts,Wind/Preload.ts}
|   +-- Electron/{Layout.astro,Bootstrap.ts,Workbench.ts,OTelBridge.ts,WorkerBundleImports.astro,Wind/Preload.ts}
|   +-- Electron/Traceparent/Bridge.ts
|   +-- Bundled/{Browser,Electron,Sessions,Workbench}/{Layout.astro,Entry.ts}
+-- Function/
|   +-- CSP.ts                     shared Content-Security-Policy
|   +-- CSP/{Function,Type,Value}/*
|   +-- Sky/Bridge.ts              sky:// bridge router
|   +-- Sky/Bridge/Install*.ts     22 domain installers
|   +-- Sky/Bridge/Function/{InstallSkyBridge,InstallHost,SelectRendererBridge,CreateTauriBridge,CreategRPCBridge,CreateBrowserBridge,ResolveHost}.ts
|   +-- Sky/Bridge/Value/{Renderer,HostGlobal,HostInvokeGlobal}.ts
|   +-- Polyfill/{Host,Tauri}.ts
|   +-- Generated/SkyChannels.ts   generated 182 sky:// channels (ProductIdentity is generated into Element/Common/TypeScript/Generated)
|   +-- RestBundle.ts
|   +-- Markup/Base.astro
|   +-- Meta.astro, Shared.ts, Debug.ts
|   +-- SmokeTest/*, Debug/*
+-- Generated/DTO/*.d.ts
+-- Export.ts
+-- env.d.ts
astro.config.ts                    Astro/Vite build config
```

### Module Map 🗺️

| Path                                          | Purpose                                                                                             |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `Source/Shell/Variants.ts`                    | Facade re-exporting the route-shell selection and table                                             |
| `Source/Shell/RouteShell.ts`                  | Shell table, selection order and page derivation over [Wind][Wind] 🍃's Route catalog               |
| `Source/Shell/RouteShell/Value/ShellTable.ts` | Ten shell rows: page, representative [Wind][Wind] 🍃 route, routes served, shape, pack and embedder |
| `Source/Shell/RouteShell/Selection/Active.ts` | Resolves `Variant`, then `LandRoute`, then profile flags, else `Browser`                            |
| `Source/Function/CSP.ts`                      | Re-exports the single CSP table, builder and prebuilt policy                                        |
| `Source/Function/Sky/Bridge.ts`               | Installs `sky://` listeners and exposes the route-selected renderer bridge                          |
| `Source/Function/Generated/SkyChannels.ts`    | Generated mirror of every [Mountain][Mountain] ⛰️ `sky://` emit site (182 channels)                 |
| `Source/Function/RestBundle.ts`               | Build-time reader and verifier for the `land.rest.bundle.v1` manifest                               |
| `Source/Function/Polyfill/Host.ts`            | Host invoke accessor (`__LAND_HOST__`, falling back to Tauri)                                       |
| `Source/Function/Polyfill/Tauri.ts`           | Tauri invoke accessors and `MountainIPCInvoke` helpers                                              |
| `Source/pages/[...Variant].astro`             | Renders a shell selected by variant; emits only the pages returned by `PagesFor()`                  |
| `Source/Workbench/Manifest.astro`             | Manifest-mode workbench shell loading the prebuilt [Rest][Rest] ⛱️ bundle                           |
| `Source/Workbench/Boot.ts`                    | Shared boot helpers: host install, invoke wait, services wait, lifecycle advance, bridge            |

---

## Shell Variants 🐚

`Source/Shell/RouteShell/Value/Variants.ts` lists the ten names;
`Source/Shell/RouteShell/Value/ShellTable.ts` maps each to its page and
[Wind][Wind] 🍃 route.

| Variant                   | Page                  | [Wind][Wind] 🍃 route | Notes                                                                      |
| ------------------------- | --------------------- | --------------------- | -------------------------------------------------------------------------- |
| `Browser`                 | /Browser              | `R1`                  | Browser workbench                                                          |
| `BrowserProxy`            | /BrowserProxy         | `R8`                  | Browser workbench with [Mountain][Mountain] ⛰️ services proxy              |
| `Electron`                | /Electron             | `R7`                  | Electron workbench with polyfills                                          |
| [`Mountain`][Mountain] ⛰️ | /Mountain             | `R3`                  | Tauri workbench                                                            |
| `Node`                    | /Node                 | `R33`                 | Node-served workbench template                                             |
| `Bundled/Browser`         | /Bundled/Browser      | `R40`                 | Vite/Astro-bundled browser workbench (`PackName: browser`, `Boot: true`)   |
| `Bundled/Electron`        | /Bundled/Electron     | `R7`                  | Vite/Astro-bundled Electron workbench (`PackName: electron`, `Boot: true`) |
| `Bundled/Sessions`        | /Bundled/Sessions     | `R40`                 | Vite/Astro-bundled sessions workbench (`PackName: sessions`, `Boot: true`) |
| `Bundled/Workbench`       | /Bundled/Workbench    | `R30`                 | Vite/Astro-bundled base workbench (`PackName: workbench`, `Boot: true`)    |
| `Mountain/WebviewHost`    | /Mountain/WebviewHost | `R35`                 | Tauri extension webview window                                             |

`Active()` returns the explicit `Variant` env value (canonical name or alias),
else `LandRoute` (a [Wind][Wind] 🍃 route id or preset), else the profile flags
([`Mountain`][Mountain] ⛰️, `Electron`, `BrowserProxy`), else `Browser`. An
unknown `Variant` throws naming the known variants.

---

## Pages and Workbench 🖥️

`Source/pages/index.astro` selects the active shell and workbench layout from
`Shell/RouteShell`; `Source/pages/[...Variant].astro` emits the per-variant
shell pages returned by `PagesFor()`. `Source/pages/Isolation.astro` installs
the Tauri isolation hook.

- `Source/Workbench/Default.astro` is the base entry;
  `Source/Workbench/Browser.astro`, `Source/Workbench/Mountain.astro` and
  `Source/Workbench/Electron/Layout.astro` are the browser,
  [Mountain][Mountain] ⛰️ and Electron compositions;
  `Source/Workbench/BrowserProxy/Layout.astro` is the services-proxy
  composition.
- `Source/Workbench/Manifest.astro` loads the prebuilt [Rest][Rest] ⛱️ workbench
  bundle when `LAND_REST_BUNDLE_MANIFEST` is set. `Source/Workbench/NLS.astro`
  preloads the VS Code NLS runtime, and `Source/Workbench/TelemetryBridge.astro`
  loads the OTLP bridge in development.
- `Source/Workbench/Electron/` carries the Electron compatibility chain
  (`Source/Workbench/Electron/Wind/Preload.ts`,
  `Source/Workbench/Electron/Bootstrap.ts`,
  `Source/Workbench/Electron/Workbench.ts`,
  `Source/Workbench/Electron/OTelBridge.ts` and
  `Source/Workbench/Electron/WorkerBundleImports.astro`) plus the
  `Source/Workbench/Electron/Traceparent/Bridge.ts` helper.
- `Source/Workbench/Boot.ts` provides the shared host-seam install, invoke and
  service waits, lifecycle advance and SkyBridge install used by the layouts.
- The four bundled workbench directories under `Source/Workbench/Bundled/` hold
  the bundled entries and layouts.

---

## SkyBridge 🌉

`Source/Function/Sky/Bridge.ts` is the bridge router;
`Source/Function/Sky/Bridge/Function/InstallSkyBridge.ts` installs every
`sky://*` listener once and resolves after the install and replay drain.
Concurrent calls share one in-flight promise. Installation is skipped when
`Disable` is `"true"`, `true` or `"1"` in `import.meta.env`, or `"1"`/`"true"`
in `localStorage`.

- 22 domain installers under `Source/Function/Sky/Bridge/` register related
  channel groups; a channel has one owner, and duplicate registrations are
  reported and skipped.
- `Source/Function/Generated/SkyChannels.ts` mirrors every
  [Mountain][Mountain] ⛰️ `sky://` emit site (182 channels; excluded from CI for
  now).
- `RendererBridge` is selected from [Wind][Wind] 🍃's route transport:
  `TauriBridge` by default, `gRPCBridge` for `VinegRPC`/`VinegRPCWeb` routes,
  and `BrowserBridge` for a browser route without Tauri or gRPC. `InstallHost()`
  installs the selected host once as `globalThis.__LAND_HOST__` and
  `globalThis.__LAND_HOST_INVOKE__` before workbench boot.
- The gRPC bridge reads the renderer endpoint, token and shell injected by
  [Mountain][Mountain] ⛰️'s `WindowBuild` (`window.__LAND_GRPC_ENDPOINT__`,
  `window.__LAND_GRPC_TOKEN__`, `window.__LAND_GRPC_SHELL__`); the token never
  comes from the page URL. [Vine][Vine] 🌿 gRPC is loopback-only,
  token-authenticated and optionally TLS-wrapped.
- Every [Mountain][Mountain] ⛰️ call from the bridge carries a correlation id
  through `CorrelateInvoke`.

Installer groups: boot marks, commands, comments, dead-channel listeners, debug,
diagnostics, editor and output, editor operations, fan-out, inline completions,
language features, notebooks, progress/terminal/workspace, SCM, search, simple
relays, status bar, tasks and decorations, tests, tree view, UI requests, and
webviews including the serializer channels.

> [!NOTE]
>
> [Mountain][Mountain] ⛰️ relays [Cocoon][Cocoon] 🦋 communication.
> [Sky][Sky] 🌌 emits a `sky://` Tauri event; [Mountain][Mountain] ⛰️ forwards
> it to the single-process [Cocoon][Cocoon] 🦋 host over [Vine][Vine] 🌿 gRPC.

---

## Content Security Policy 🔒

`Source/Function/CSP.ts` exports `ContentSecurityPolicyConfiguration` (the
single directive table), `BuildContentSecurityPolicy` (the serialiser) and the
pre-built `ContentSecurityPolicy` value. `Source/pages/index.astro` and the
`Source/Shell/Browser.astro`, `Source/Shell/BrowserProxy.astro`,
`Source/Shell/Electron.astro` and `Source/Shell/Mountain.astro` pages render
that one value;
`Source/Function/CSP/Value/ContentSecurityPolicyConfiguration.ts` is the table.

The policy sets `default-src 'none'`, allows the workbench's own `vscode-file:`,
`vscode-webview:`, `localhost` and `tauri.localhost` sources, permits loopback
connections for the local OTLP collector, and declares the `trusted-types` list
including `WorkerApplication` for the Worker's service-worker script URL policy.

---

## Route Mapping 🧭

[Sky][Sky] 🌌 does not keep a generated `SurfaceTable` or `Module` registry.
`Source/Shell/RouteShell.ts` maps each shell variant to a row in
`Source/Shell/RouteShell/Value/ShellTable.ts`; every row reads its `Shape` from
[Wind][Wind] 🍃's `RouteCatalog` (exported by `@codeeditorland/wind`) and
derives:

- the workbench layout kind (`WorkbenchTypeOf`),
- the embedder identifier (`EmbedderOf`: `desktop` for `Electron`/`Tauri`
  shells, else `browser`),
- the bundled pack (`BundledVariantFor`, `PackForRoute`),
- the pages a build emits (`PagesFor`).

[Wind][Wind] 🍃's Route catalog is the single source of route ids (`R1`-`R43`)
and presets; [Sky][Sky] 🌌 reads it through `@codeeditorland/wind` and never
copies it.

---

## Build 🏗️

- `pnpm Run` runs `sh Source/Run.sh`: it sources the shared [Rest][Rest] ⛱️
  binary resolver, resolves the [Rest][Rest] ⛱️ binary, evaluates
  `Rest Provider` output, then runs `astro dev --host`.
- `pnpm prepublishOnly` runs `sh Source/prepublishOnly.sh`, which resolves the
  workspace [`Maintain`][Maintain] 💪🏻 binary (debug then release, accepting the
  `.exe` suffix, with `MaintainBinary` overriding) and invokes
  `Maintain Pages --Variant "${Variant:-}"`.
- `Source/Run.sh` and `Source/prepublishOnly.sh` are [Sky][Sky] 🌌's own
  scripts; [Maintain][Maintain] 💪🏻 owns the build/update/format CLI.
- `astro.config.ts` builds to `Target` as a static site on port 9999, resolves
  the `Variant`/`Pack`/`LandRoute` inputs, and switches to manifest mode when
  `LAND_REST_BUNDLE_MANIFEST` is set.
- `pnpm test` runs `vitest --run`; `pnpm type-check` runs
  `tsc --noEmit -p tsconfig.check.json`.
- Telemetry is OTLP only and development-opt-in; the OTLP bridge is imported
  only when `import.meta.env.DEV` is true and requires both `Capture` and `Emit`
  to be `"true"`. Land's shared telemetry environment sets `Capture=false` and
  `Emit=false`.

---

## Related Documentation 📖

- [Wind](https://github.com/CodeEditorLand/Wind/tree/Current/Documentation/GitHub/Architecture.md) 🍃 -
  route catalog and UI services owner
- [Rest](https://github.com/CodeEditorLand/Rest/tree/Current/Documentation/GitHub/Architecture.md) ⛱️ -
  compiled workbench tree owner
- [Cocoon](https://github.com/CodeEditorLand/Cocoon/tree/Current/Documentation/GitHub/Architecture.md) 🦋 -
  single-process Node extension host
- [Worker](https://github.com/CodeEditorLand/Worker/tree/Current/Documentation/GitHub/Architecture.md) 🍩 -
  service worker
- [Mountain](https://github.com/CodeEditorLand/Mountain/tree/Current/Documentation/GitHub/Architecture.md) ⛰️ -
  native host and event relay
- [Polyfills](https://github.com/CodeEditorLand/Land/tree/Current/Documentation/GitHub/Polyfills.md) -
  workbench compatibility layer

---

**Project Maintainers:** Source Open
([Source/Open@Editor.Land](mailto:Source/Open@Editor.Land)) |
[GitHub Repository](https://github.com/CodeEditorLand/Sky) |
[Report an Issue](https://github.com/CodeEditorLand/Sky/issues)

---

## Reference Links 🔗

[Air]: https://GitHub.Com/CodeEditorLand/Air
[Cache]: https://GitHub.Com/CodeEditorLand/Cache
[Cocoon]: https://GitHub.Com/CodeEditorLand/Cocoon
[Common]: https://GitHub.Com/CodeEditorLand/Common
[Echo]: https://GitHub.Com/CodeEditorLand/Echo
[Editor]: https://GitHub.Com/DependencyCodeEditorLand/Editor
[Exchange]: https://GitHub.Com/CodeEditorLand/Exchange
[Grove]: https://GitHub.Com/CodeEditorLand/Grove
[Land]: https://GitHub.Com/CodeEditorLand/Land
[Maintain]: https://GitHub.Com/CodeEditorLand/Maintain
[Mist]: https://GitHub.Com/CodeEditorLand/Mist
[Mountain]: https://GitHub.Com/CodeEditorLand/Mountain
[Rest]: https://GitHub.Com/CodeEditorLand/Rest
[SideCar]: https://GitHub.Com/CodeEditorLand/SideCar
[Sky]: https://GitHub.Com/CodeEditorLand/Sky
[Vine]: https://GitHub.Com/CodeEditorLand/Vine
[Water]: https://GitHub.Com/CodeEditorLand/Water
[Wind]: https://GitHub.Com/CodeEditorLand/Wind
[Worker]: https://GitHub.Com/CodeEditorLand/Worker
