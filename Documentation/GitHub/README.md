# Sky - UI Shell and Bridge Element

Sky is the browser-side UI shell layer for CodeEditorLand. It composes the
editor webview pages with Astro, renders the workbench from the compiled tree
provided by Rest, and bridges `sky://` events from Wind and Mountain to the
workbench.

Refer to [Architecture.md](./Architecture.md) and [DeepDive.md](./DeepDive.md).

## Current shape

- **Ten shells.** `Source/Shell/Variants.ts` declares the variants: `Browser`,
  `BrowserProxy`, `Electron`, `Mountain`, `Node`, `Bundled/Browser`,
  `Bundled/Electron`, `Bundled/Sessions`, `Bundled/Workbench`, and
  `Mountain/WebviewHost`.
- **Shared CSP.** Every shell renders the one policy from
  `Source/Function/CSP.ts`; there is no per-shell CSP copy.
- **Wind dropped its generated `SurfaceTable`.** `SurfaceTree::Elements()` is
  empty, so Sky resolves its workbench surface locally rather than consuming a
  generated `Configuration/Generated/SurfaceTable.ts`/`Module.ts`.
- **Cocoon is single-process.** Sky's bridge reaches the extension host through
  Mountain; Cocoon hosts vanilla `extensionHostProcess.js` in one process.
- **Rest owns the compiled tree.** Sky loads the workbench from Rest's compiled
  package, not a separate compiled-tree Element.
- **Telemetry.** OTLP only, dev opt-in; PostHog is decommissioned.
- **Shell scripts.** `prepublishOnly` runs `sh Source/prepublishOnly.sh`, which
  resolves the workspace `Maintain` binary (or `MaintainBinary`) and invokes its
  `Pages` verb.

---

**Project Maintainers:** Source Open
([Source/Open@Editor.Land](mailto:Source/Open@Editor.Land)) |
[GitHub Repository](https://github.com/CodeEditorLand/Sky) |
[Report an Issue](https://github.com/CodeEditorLand/Sky/issues)
