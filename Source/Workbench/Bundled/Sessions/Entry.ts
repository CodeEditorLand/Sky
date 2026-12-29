/**
 * # Sky/Source/Workbench/Bundled/Sessions/Entry.ts: Rollup graph root for the bundled Sessions workbench.
 *
 * ## Contract
 *
 * - Fills `globalThis._VSCODE_FILE_ROOT` with the module URL and `globalThis._VSCODE_PRODUCT_JSON` with `{}` only when unset (`??=`).
 * - Marks `land:bundled:sessions:start`, imports `@codeeditorland/rest/.../out/vs/sessions/browser/workbench.js`, then marks `land:bundled:sessions:imported` and measures `land:bundled:sessions:import`.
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

performance.mark(TelemetryEvents.MarkBundledSessionsStart);

await import("@codeeditorland/rest/Target/Microsoft/VSCode/out/vs/sessions/browser/workbench.js");

performance.mark(TelemetryEvents.MarkBundledSessionsImported);

performance.measure(
	TelemetryEvents.MarkBundledSessionsImport,

	TelemetryEvents.MarkBundledSessionsStart,

	TelemetryEvents.MarkBundledSessionsImported,
);

export default {};
