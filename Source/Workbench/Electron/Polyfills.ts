/**
 * # Sky/Source/Workbench/Electron/Polyfills.ts: loads the Electron API polyfills for the Electron workbench.
 *
 * ## Contract
 *
 * - `Polyfills` lists three lazy loaders in install order: `Source/Function/Polyfill/Process/Polyfill.ts`, `Source/Function/Polyfill/File/Protocol/Shim.ts`, `Source/Function/Polyfill/IPC/Renderer/Shim.ts`.
 * - `PolyfillCount` is `Polyfills.length`, so it cannot drift from the list.
 * - Awaits `Source/Function/Polyfill/Telemetry.ts` first, then awaits each loader in order; default-exports `{}`.
 * - `MUST` load telemetry before the others: it installs `globalThis.__LAND_POLYFILL_TELEMETRY__`, which the other polyfills call through optional chaining.
 *
 * ## Limits
 *
 * - Swallows the first error from any import: remaining polyfills are not installed and nothing is reported.
 * - Does not verify that a polyfill actually defined its target global.
 *
 * Because: the polyfills belong to Sky's own `Source/Function/Polyfill/*` tree, so they are imported by relative path rather than from another component's build output.
 */

/** The polyfill loaders, in install order. Telemetry loads first, separately. */
export const Polyfills: readonly (() => Promise<unknown>)[] = [
	() => import("../../Function/Polyfill/Process/Polyfill.ts"),

	() => import("../../Function/Polyfill/File/Protocol/Shim.ts"),

	() => import("../../Function/Polyfill/IPC/Renderer/Shim.ts"),
];

/** Number of polyfills the loader installs. */
export const PolyfillCount = Polyfills.length;

try {
	// The polyfills are Sky's own: `Source/Function/Polyfill/*`, imported here
	// by relative path.
	//
	// They polyfill Electron APIs for the webview Sky builds, so they belong to
	// Sky. A component that loads a payload should own it; importing another
	// component's build product is reading a file nobody promises to write.
	//
	// Telemetry MUST load first - it installs
	// `globalThis.__LAND_POLYFILL_TELEMETRY__` which the other polyfills
	// reference from their silent catches. `Workbench/Electron/Post/Hog/Bridge.ts`
	// later wires a real handler via `Set(...)`; before that, calls are
	// no-op'd.
	await import("../../Function/Polyfill/Telemetry.ts");

	for (const Load of Polyfills) await Load();
} catch (_Error: unknown) {}

export default {};
