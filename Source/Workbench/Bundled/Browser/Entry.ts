/**
 * # Sky/Source/Workbench/Bundled/Browser/Entry.ts: Rollup graph root for the bundled Browser workbench.
 *
 * ## Contract
 *
 * - Fills `globalThis._VSCODE_FILE_ROOT` with the module URL and `globalThis._VSCODE_PRODUCT_JSON` with `{}` only when unset (`??=`).
 * - Marks `land:bundled:browser:start`, imports `@codeeditorland/rest/.../out/vs/code/browser/workbench/workbench.js`, then marks `land:bundled:browser:imported` and measures `land:bundled:browser:import`.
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

performance.mark(TelemetryEvents.MarkBundledBrowserStart);

await import("@codeeditorland/rest/Target/Microsoft/VSCode/out/vs/code/browser/workbench/workbench.js");

performance.mark(TelemetryEvents.MarkBundledBrowserImported);

performance.measure(
	TelemetryEvents.MarkBundledBrowserImport,

	TelemetryEvents.MarkBundledBrowserStart,

	TelemetryEvents.MarkBundledBrowserImported,
);

export default {};
