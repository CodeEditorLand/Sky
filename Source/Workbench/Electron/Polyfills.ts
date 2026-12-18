/**
 * electron-polyfills.ts - Electron API polyfills loader for Electron workbench
 *
 * Loads the Electron API polyfills that make the browser environment act like
 * Electron. `Polyfills` is the list; `PolyfillCount` is derived from it so no
 * comment states a number that drifts when the set changes:
 *   - ProcessPolyfill      Node.js process object
 *   - FileProtocolShim     vscode-file:// protocol handling
 *   - IPCRendererShim      Electron IPC communication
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
	// reference from their silent catches. Sky's `PostHogBridge.ts`
	// later wires a real handler via `Set(...)`; before that, calls are
	// no-op'd.
	await import("../../Function/Polyfill/Telemetry.ts");

	for (const Load of Polyfills) await Load();
} catch (_Error: unknown) {}

export default {};
