/**
 * # Sky/Source/Workbench/BrowserProxy/Workbench.ts: loads the browser workbench bundle for the BrowserProxy workbench.
 *
 * ## Contract
 *
 * - Marks `land:browserproxy:workbench:start`, dynamically imports `WorkbenchURL` (held in a `const` so Rollup cannot resolve it to a literal and inline it), then marks `land:browserproxy:workbench:loaded`.
 * - Schedules a 2000 ms timer that records `land:browserproxy:proxy:probe` with `detail.available` from whether `window.__MOUNTAIN_PROXY__` is defined.
 * - Marks `land:browserproxy:workbench:error` and warns once on an import failure; default-exports `{}`.
 *
 * ## Limits
 *
 * - Does not verify or log the initial workbench state beyond the proxy probe mark.
 * - Does not retry a failed import.
 */

import {
	TelemetryAttributes,
	TelemetryEvents,
} from "@codeeditorland/common/Generated/TelemetrySchema/Constants.js";

import {
	ScheduleTimeout,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";

/** `Window` widened with the optional Mountain proxy handle read after load. */
interface MountainProxyWindow extends Window {

	__MOUNTAIN_PROXY__?: unknown;
}

try {

	performance.mark(TelemetryEvents.MarkBrowserProxyWorkbenchStart);

	// Variable URL: Rollup only analyzes string literals - an identifier
	// reference is treated as truly dynamic and never resolved at build time.
	const WorkbenchURL = "/vs/code/browser/workbench/workbench.js";

	await import(WorkbenchURL);

	performance.mark(TelemetryEvents.MarkBrowserProxyWorkbenchLoaded);

	ScheduleTimeout(
		SystemClock,

		() => {
			try {
				performance.mark(TelemetryEvents.MarkBrowserProxyProxyProbe, {
					detail: {
						[TelemetryAttributes.Available]:
							(window as MountainProxyWindow)[
								"__MOUNTAIN_PROXY__"
							] !== undefined,
					},
				});
			} catch {
				/* probing is best-effort */
			}
		},

		2000,
	);
} catch (error: unknown) {

	performance.mark(TelemetryEvents.MarkBrowserProxyWorkbenchError);

	try {
		console.warn(
			"[BrowserProxy/Workbench] workbench import failed:",

			error,
		);
	} catch {
		/* console may be replaced */
	}
}

export default {};
