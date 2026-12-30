/**
 * # Sky/Source/Workbench/Electron/Workbench.ts: loads the Electron workbench bundle and marks its render state.
 *
 * ## Contract
 *
 * - Marks `land:workbench:start`, imports `/Static/Application/vs/code/electron-browser/workbench/workbench.js` with `@vite-ignore`, marks `land:workbench:imported` and measures `land:workbench:import`.
 * - Schedules `land:workbench:check:<Delay>ms` marks at 2000, 5000, 10000 and 20000 ms with `detail.rendered` set from `document.querySelector(".monaco-workbench")`.
 * - The render-state polling is development-only: it sits behind the build-time `__DEV__` define, so release builds fold it out and schedule no timers.
 * - Default-exports `{}`.
 *
 * ## Limits
 *
 * - Does not write to `console.*`; an import failure only marks `land:workbench:error` and skips the render checks.
 * - Does not await the render checks or the workbench mount.
 * - Does not install webview polyfills: `requestIdleCallback`, `cancelIdleCallback`, `queryLocalFonts` and the Blob worker URL rewrite are prepended to `workbench.js` by Rest's `Rewrite::Payload` (`Payload/WebViewPolyfills.ts`), and the page-level `__name` shim comes from `Function/Markup/Base.astro`.
 */

import { TelemetryEvents } from "@codeeditorland/common/Generated/TelemetrySchema/Constants.js";

declare const __DEV__: boolean | undefined;

try {

	performance.mark(TelemetryEvents.MarkWorkbenchStart);

	const WorkbenchURL =
		"/Static/Application/vs/code/electron-browser/workbench/workbench.js";

	await import(/* @vite-ignore */ WorkbenchURL);

	performance.mark(TelemetryEvents.MarkWorkbenchImported);

	performance.measure(
		TelemetryEvents.MarkWorkbenchImport,

		TelemetryEvents.MarkWorkbenchStart,

		TelemetryEvents.MarkWorkbenchImported,
	);

	// Diagnostic: poll for workbench render state via performance marks.
	// Development-only: the `__DEV__` define is `false` in release builds, so
	// the bundler drops the timers and DOM queries entirely.
	if (typeof __DEV__ !== "undefined" && __DEV__) {
		const { ScheduleTimeout, SystemClock } =
			await import("@codeeditorland/common/Target/Function/Clock.js");

		const CheckIntervals = [2000, 5000, 10000, 20000];

		for (const Delay of CheckIntervals) {
			ScheduleTimeout(
				SystemClock,

				() => {
					const HasWorkbench =
						!!document.querySelector(".monaco-workbench");

					performance.mark(`land:workbench:check:${Delay}ms`, {
						detail: { rendered: HasWorkbench },
					});
				},

				Delay,
			);
		}
	}
} catch {

	performance.mark(TelemetryEvents.MarkWorkbenchError);
}

export default {};
