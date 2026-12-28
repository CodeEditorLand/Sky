# [Sky][Sky] 🌌 - UI Shell and Bridge Element

[Sky][Sky] 🌌 is the browser-side UI shell and bridge Element of CodeEditorLand.
It composes the editor webview pages with Astro, renders the workbench from the
compiled tree provided by [Rest][Rest] ⛱️, and routes `sky://` events from
[Wind][Wind] 🍃 and [Mountain][Mountain] ⛰️ to the workbench.

Refer to [Architecture.md](./Architecture.md) for the layer map and
[DeepDive.md](./DeepDive.md) for module-level details.

---

## Table of Contents 📑

1. [Current shape](#current-shape)
2. [Source map](#source-map)
3. [Boundaries](#boundaries)
4. [Documentation](#documentation)

---

## Current shape 🧭

- **Ten shells.** `Source/Shell/RouteShell/Value/Variants.ts` lists `Browser`,
  `BrowserProxy`, `Electron`, [`Mountain`][Mountain] ⛰️, `Node`,
  `Bundled/Browser`, `Bundled/Electron`, `Bundled/Sessions`, `Bundled/Workbench`
  and `Mountain/WebviewHost`; `Source/Shell/RouteShell/Value/ShellTable.ts` maps
  each onto a [Wind][Wind] 🍃 route.
- **Shared CSP.** The shell pages render the one policy built from
  `Source/Function/CSP/Value/ContentSecurityPolicyConfiguration.ts` through
  `Source/Function/CSP.ts`.
- **SkyBridge.** `Source/Function/Sky/Bridge.ts` installs 22 domain installers
  under `Source/Function/Sky/Bridge/`;
  `Source/Function/Generated/SkyChannels.ts` mirrors 182 `sky://` channels
  (excluded from CI for now).
- **Route-selected host.**
  `Source/Function/Sky/Bridge/Function/SelectRendererBridge.ts` selects
  `TauriBridge`, `gRPCBridge` ([Vine][Vine] 🌿 gRPC) or `BrowserBridge` from
  [Wind][Wind] 🍃's route transport; `InstallHost()` installs the host seam as
  `globalThis.__LAND_HOST__`.
- **[Rest][Rest] ⛱️ owns the compiled tree.** [Sky][Sky] 🌌 loads the workbench
  from [Rest][Rest] ⛱️'s package; with `LAND_REST_BUNDLE_MANIFEST` set,
  `Source/Workbench/Manifest.astro` loads the prebuilt `land.rest.bundle.v1`
  bundle.
- **Telemetry.** OTLP only, development-opt-in;
  `Source/Workbench/TelemetryBridge.astro` loads
  `Source/Workbench/Electron/OTelBridge.ts` only in development.
- **Build scripts.** [Sky][Sky] 🌌 keeps `Source/Run.sh` (dev server) and
  `Source/prepublishOnly.sh` (`Maintain Pages --Variant`);
  [Maintain][Maintain] 💪🏻 owns the build/update/format CLI.

## Source map 🗺️

| Path                                | Role                                                                                                                                                                                                                                              |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Source/pages/`                     | `Source/pages/index.astro`, `Source/pages/[...Variant].astro`, `Source/pages/Isolation.astro`                                                                                                                                                     |
| `Source/Shell/`                     | Shell pages (`Browser`, `BrowserProxy`, `Electron`, [`Mountain`][Mountain] ⛰️, `Node`, `Source/Shell/Bundled/`, `Mountain/WebviewHost`) and `RouteShell` mapping                                                                                  |
| `Source/Workbench/`                 | Workbench compositions (`Browser`, `Default`, [`Mountain`][Mountain] ⛰️, `Electron`, `BrowserProxy`, `Source/Workbench/Bundled/`, `Manifest`), `Source/Workbench/Boot.ts`, `Source/Workbench/NLS.astro`, `Source/Workbench/TelemetryBridge.astro` |
| `Source/Function/Sky/Bridge/`       | `Source/Function/Sky/Bridge/Install*.ts` domain installers, renderer bridges, host seam and correlation                                                                                                                                           |
| `Source/Function/CSP/`              | Shared directive table, builder and pre-built policy                                                                                                                                                                                              |
| `Source/Function/RestBundle/`       | `land.rest.bundle.v1` manifest reader, validator, runtime mapper and copier                                                                                                                                                                       |
| `Source/Function/Generated/`        | `Source/Function/Generated/SkyChannels.ts` (182 channels); product identity is generated once into `Element/Common/TypeScript/Generated/ProductIdentity.ts` (`@codeeditorland/common/Generated/ProductIdentity.js`)                                |
| `Source/Function/Polyfill/`         | `Source/Function/Polyfill/Host.ts` and `Source/Function/Polyfill/Tauri.ts` invoke accessors                                                                                                                                                       |
| `Source/Function/Markup/Base.astro` | Base document markup                                                                                                                                                                                                                              |
| `astro.config.ts`                   | Astro/Vite build configuration                                                                                                                                                                                                                    |

## Boundaries 🚧

- [Wind][Wind] 🍃 owns the route catalog (`R1`-`R43`), transport selection and
  the `window.vscode` preload; [Sky][Sky] 🌌 consumes them through
  `@codeeditorland/wind`.
- [Rest][Rest] ⛱️ owns the compiled VS Code tree and the workbench bundle
  manifest; [Sky][Sky] 🌌 copies only the manifest-declared files in manifest
  mode.
- [Mountain][Mountain] ⛰️ owns the native host, lifecycle phases and `sky://`
  event emission; [Sky][Sky] 🌌's bridge translates events into workbench
  actions.
- [Cocoon][Cocoon] 🦋 is the single-process Node extension host; [Sky][Sky] 🌌
  reaches it through [Mountain][Mountain] ⛰️'s relay over [Vine][Vine] 🌿 gRPC
  (loopback, token-authenticated, optionally TLS).
- [Worker][Worker] 🍩 owns the service worker; [Sky][Sky] 🌌 loads the Worker's
  CSS loader, Trusted Types policy and registration scripts in that order.
- `Source/Function/Generated/SkyChannels.ts` is generated from
  [Mountain][Mountain] ⛰️ emit sites and is excluded from CI for now.

## Documentation 📖

- [Architecture.md](./Architecture.md) - layer map, shell variants, CSP, route
  mapping and build
- [DeepDive.md](./DeepDive.md) - module-level details, SkyBridge installers,
  telemetry and configuration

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
