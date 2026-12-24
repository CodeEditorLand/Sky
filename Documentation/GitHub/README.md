# Sky - UI Shell and Bridge Element

Sky is the browser-side UI shell and bridge Element of CodeEditorLand. It
composes the editor webview pages with Astro, renders the workbench from the
compiled tree provided by Rest, and routes `sky://` events from Wind and
Mountain to the workbench.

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
  `BrowserProxy`, `Electron`, `Mountain`, `Node`, `Bundled/Browser`,
  `Bundled/Electron`, `Bundled/Sessions`, `Bundled/Workbench` and
  `Mountain/WebviewHost`; `Source/Shell/RouteShell/Value/ShellTable.ts` maps
  each onto a Wind route.
- **Shared CSP.** The shell pages render the one policy built from
  `Source/Function/CSP/Value/ContentSecurityPolicyConfiguration.ts` through
  `Source/Function/CSP.ts`.
- **SkyBridge.** `Source/Function/Sky/Bridge.ts` installs 22 domain installers
  under `Source/Function/Sky/Bridge/`;
  `Source/Function/Generated/SkyChannels.ts` mirrors 182 `sky://` channels
  (excluded from CI for now).
- **Route-selected host.**
  `Source/Function/Sky/Bridge/Function/SelectRendererBridge.ts` selects
  `TauriBridge`, `GrpcBridge` (Vine gRPC) or `BrowserBridge` from Wind's route
  transport; `InstallHost()` installs the host seam as
  `globalThis.__LAND_HOST__`.
- **Rest owns the compiled tree.** Sky loads the workbench from Rest's package;
  with `LAND_REST_BUNDLE_MANIFEST` set, `Source/Workbench/Manifest.astro` loads
  the prebuilt `land.rest.bundle.v1` bundle.
- **Telemetry.** OTLP only, development-opt-in;
  `Source/Workbench/TelemetryBridge.astro` loads
  `Source/Workbench/Electron/OTELBridge.ts` only in development.
- **Build scripts.** Sky keeps `Source/Run.sh` (dev server) and
  `Source/prepublishOnly.sh` (`Maintain Pages --Variant`); Maintain owns the
  build/update/format CLI.

## Source map 🗺️

| Path                                | Role                                                                                                                                                                                                                               |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Source/pages/`                     | `Source/pages/index.astro`, `Source/pages/[...Variant].astro`, `Source/pages/Isolation.astro`                                                                                                                                      |
| `Source/Shell/`                     | Shell pages (`Browser`, `BrowserProxy`, `Electron`, `Mountain`, `Node`, `Source/Shell/Bundled/`, `Mountain/WebviewHost`) and `RouteShell` mapping                                                                                  |
| `Source/Workbench/`                 | Workbench compositions (`Browser`, `Default`, `Mountain`, `Electron`, `BrowserProxy`, `Source/Workbench/Bundled/`, `Manifest`), `Source/Workbench/Boot.ts`, `Source/Workbench/NLS.astro`, `Source/Workbench/TelemetryBridge.astro` |
| `Source/Function/Sky/Bridge/`       | `Source/Function/Sky/Bridge/Install*.ts` domain installers, renderer bridges, host seam and correlation                                                                                                                            |
| `Source/Function/CSP/`              | Shared directive table, builder and pre-built policy                                                                                                                                                                               |
| `Source/Function/RestBundle/`       | `land.rest.bundle.v1` manifest reader, validator, runtime mapper and copier                                                                                                                                                        |
| `Source/Function/Generated/`        | `Source/Function/Generated/SkyChannels.ts` (182 channels) and `Source/Function/Generated/ProductIdentity.ts`                                                                                                                       |
| `Source/Function/Polyfill/`         | `Source/Function/Polyfill/Host.ts` and `Source/Function/Polyfill/Tauri.ts` invoke accessors                                                                                                                                        |
| `Source/Function/Markup/Base.astro` | Base document markup                                                                                                                                                                                                               |
| `astro.config.ts`                   | Astro/Vite build configuration                                                                                                                                                                                                     |

## Boundaries 🚧

- Wind owns the route catalog (`R1`-`R43`), transport selection and the
  `window.vscode` preload; Sky consumes them through `@codeeditorland/wind`.
- Rest owns the compiled VS Code tree and the workbench bundle manifest; Sky
  copies only the manifest-declared files in manifest mode.
- Mountain owns the native host, lifecycle phases and `sky://` event emission;
  Sky's bridge translates events into workbench actions.
- Cocoon is the single-process Node extension host; Sky reaches it through
  Mountain's relay over Vine gRPC (loopback, token-authenticated, optionally
  TLS).
- Worker owns the service worker; Sky loads the Worker's CSS loader, Trusted
  Types policy and registration scripts in that order.
- `Source/Function/Generated/SkyChannels.ts` is generated from Mountain emit
  sites and is excluded from CI for now.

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
