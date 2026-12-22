/**
 * # Sky/Source/Workbench/BrowserProxy/Wind/Preload.ts: Wind preload for the BrowserProxy workbench.
 *
 * ## Contract
 *
 * - Awaits `Install()` from `@codeeditorland/wind` at top level, then marks `land:browserproxy:preload:done`.
 * - Marks `land:browserproxy:preload:start` before install and `land:browserproxy:preload:error` if install throws.
 * - `MUST NOT` write to `console.*`; progress is observable only through `performance.mark()` entries.
 *
 * ## Limits
 *
 * - Swallows the install error: a failed install leaves only the `land:browserproxy:preload:error` mark.
 * - Does not check that `Install` completed any specific setup.
 */

import Install from "@codeeditorland/wind/Target/Function/Install/Function/Install";

try {

	performance.mark("land:browserproxy:preload:start");

	await Install();

	performance.mark("land:browserproxy:preload:done");
} catch {

	performance.mark("land:browserproxy:preload:error");
}
