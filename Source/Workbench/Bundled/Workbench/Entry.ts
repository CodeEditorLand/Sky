/**
 * # Sky/Source/Workbench/Bundled/Workbench/Entry.ts: Rollup graph root for the bundled workbench boot entry.
 *
 * ## Contract
 *
 * - Fills `globalThis._VSCODE_FILE_ROOT` with the module URL and `globalThis._VSCODE_PRODUCT_JSON` with `{}` only when unset (`??=`).
 * - Fills `globalThis.__LAND_BUILTIN_EXTENSIONS_ROOT__` with `${origin}/Static` only when unset (`??=`), so Rest's manifest-backed builtin scanner reads `/Static/extensions.manifest.json` and roots each row at `/Static/extensions/<name>` (the bundled shell's real extension tree) instead of the `_VSCODE_FILE_ROOT` (`/Static/Application/`) relative `extensions/` directory, which is empty in this layout.
 * - Marks `land:bundled:workbench:start`, imports `@codeeditorland/rest/.../out/vs/code/browser/workbench/workbench.js` (the working web boot; `out/vs/workbench/browser/workbench.js` is the non-booting `Workbench` class module), then marks `land:bundled:workbench:imported` and measures `land:bundled:workbench:import`.
 * - Default-exports `{}`.
 *
 * ## Limits
 *
 * - Does not await workbench readiness or catch import failure; a rejected import fails the module.
 * - Does not populate `_VSCODE_PRODUCT_JSON`; an existing value is left untouched.
 * - Does not define `globalThis.__name`: the page-level shim in `Function/Markup/Base.astro` owns it.
 */

import { TelemetryEvents } from "@codeeditorland/common/Generated/TelemetrySchema/Constants.js";

(globalThis as never as { _VSCODE_FILE_ROOT?: string })._VSCODE_FILE_ROOT ??=
	new URL("./", import.meta.url).href;

(
	globalThis as never as { _VSCODE_PRODUCT_JSON?: object }
)._VSCODE_PRODUCT_JSON ??= {};

// The bundled shell serves the Rest tree under `/Static`: extensions live at
// `/Static/extensions/<name>` and the manifest at
// `/Static/extensions.manifest.json` (`Maintain` materializes both).
// `_VSCODE_FILE_ROOT` is `/Static/Application/` (Base.astro), whose
// `extensions/` directory is empty, so tell Rest's manifest-backed builtin
// scanner the real root; it then lists and locates every builtin for the web
// workbench and the browser extension host.
(
	globalThis as never as { __LAND_BUILTIN_EXTENSIONS_ROOT__?: string }
).__LAND_BUILTIN_EXTENSIONS_ROOT__ ??= `${window.location.origin}/Static`;

performance.mark(TelemetryEvents.MarkBundledWorkbenchStart);

await import("@codeeditorland/rest/Target/Microsoft/VSCode/out/vs/code/browser/workbench/workbench.js");

performance.mark(TelemetryEvents.MarkBundledWorkbenchImported);

performance.measure(
	TelemetryEvents.MarkBundledWorkbenchImport,

	TelemetryEvents.MarkBundledWorkbenchStart,

	TelemetryEvents.MarkBundledWorkbenchImported,
);

export default {};
