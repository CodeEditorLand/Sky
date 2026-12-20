/**
 * # Sky/Source/Workbench/BrowserProxy/Workbench.ts: loads the browser workbench bundle for the BrowserProxy workbench.
 *
 * ## Contract
 *
 * - Dynamically imports `WorkbenchURL`, held in a `const` so Rollup cannot resolve it to a literal and inline it.
 * - Schedules a 2000 ms timer that reads `window.__MOUNTAIN_PROXY__` and discards it.
 * - Swallows any import error and default-exports `{}`.
 *
 * ## Limits
 *
 * - Does not verify or log the initial workbench state; the timer callback's value is discarded with `void`.
 * - Does not retry a failed import or report it.
 */

/** `Window` widened with the optional Mountain proxy handle read after load. */
interface MountainProxyWindow extends Window {

	__MOUNTAIN_PROXY__?: unknown;
}

try {

	// Variable URL: Rollup only analyzes string literals - an identifier
	// reference is treated as truly dynamic and never resolved at build time.
	const WorkbenchURL = "/vs/code/browser/workbench/workbench.js";

	await import(WorkbenchURL);

	setTimeout(async () => {
		const mountainProxy = (window as MountainProxyWindow)[
			"__MOUNTAIN_PROXY__"
		];

		void mountainProxy;
	}, 2000);
} catch (error: unknown) {}

export default {};
