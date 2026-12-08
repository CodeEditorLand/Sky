/**
 * Wind preload installation for Electron workbench (A3).
 * Zero console.* output. Tracing via performance.mark().
 *
 * This module must NOT use top-level `await`. A module with top-level await is
 * emitted by the bundler as a **zero-byte chunk**, so `Install()` never ran,
 * `window.vscode` was never installed, and `workbench.js` died on its first
 * `preloadGlobals.process` read - the workbench never mounted while every
 * script still returned 200. Export the promise instead and let the caller
 * await it, which keeps the ordering without the TLA that breaks emission.
 */

import Install from "@codeeditorland/wind/Target/Function/Install/Function/Install";

performance.mark("land:preload:start");

export const Ready: Promise<void> = Promise.resolve()
	.then(() => Install())
	.then(() => {
		performance.mark("land:preload:done");

		performance.measure(
			"land:preload",

			"land:preload:start",

			"land:preload:done",
		);
	})
	.catch(() => {
		performance.mark("land:preload:error");
	});

export default Ready;
