/**
 * # Sky/Source/Workbench/Electron/Workbench.ts: loads the Electron workbench bundle and marks its render state.
 *
 * ## Contract
 *
 * - Marks `land:workbench:start`, imports `/Static/Application/vs/code/electron-browser/workbench/workbench.js` with `@vite-ignore`, marks `land:workbench:imported` and measures `land:workbench:import`.
 * - Schedules `land:workbench:check:<Delay>ms` marks at 2000, 5000, 10000 and 20000 ms with `detail.rendered` set from `document.querySelector(".monaco-workbench")`.
 * - Default-exports `{}`.
 *
 * ## Limits
 *
 * - Does not write to `console.*`; an import failure only marks `land:workbench:error` and skips the render checks.
 * - Does not await the render checks or the workbench mount.
 * - Does not install webview polyfills: `requestIdleCallback`, `cancelIdleCallback`, `queryLocalFonts` and the Blob worker URL rewrite are prepended to `workbench.js` by Rest's `Rewrite::Payload` (`Payload/WebViewPolyfills.ts`), and the page-level `__name` shim comes from `Function/Markup/Base.astro`.
 */

try {

	performance.mark("land:workbench:start");

	const WorkbenchURL =
		"/Static/Application/vs/code/electron-browser/workbench/workbench.js";

	await import(/* @vite-ignore */ WorkbenchURL);

	performance.mark("land:workbench:imported");

	performance.measure(
		"land:workbench:import",

		"land:workbench:start",

		"land:workbench:imported",
	);

	// Diagnostic: poll for workbench render state via performance marks.
	const CheckIntervals = [2000, 5000, 10000, 20000];

	for (const Delay of CheckIntervals) {
		setTimeout(() => {
			const HasWorkbench = !!document.querySelector(".monaco-workbench");

			performance.mark(`land:workbench:check:${Delay}ms`, {
				detail: { rendered: HasWorkbench },
			});
		}, Delay);
	}
} catch {

	performance.mark("land:workbench:error");
}

export default {};
