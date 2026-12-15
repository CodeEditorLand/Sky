/**
 * electron-polyfills.ts - Electron API polyfills loader for Electron workbench
 *
 * This script loads all 7 Electron API polyfills to make the browser environment
 * act like Electron. These polyfills provide:
 * 1. ProcessPolyfill - Node.js process object
 * 2. FileProtocolShim - vscode-file:// protocol handling
 * 3. FileSystemPolyfill - fs module polyfill
 * 4. IPCRendererShim - Electron IPC communication
 * 5. ChildProcessPolyfill - child_process module
 * 6. NativeModulePolyfill - native module loading
 * 7. SharedProcessProxy - Shared process communication
 */

try {

	// The polyfills are Sky's own: `Source/Function/Polyfill/*`, imported here
	// by relative path. They used to live in `Element/Output` and be imported as
	// `@codeeditorland/output/Configuration/Polyfill/*.js` - a directory written
	// by an esbuild step that no longer runs, so the import resolved only on a
	// machine where an old build had left it behind and never on a clean clone.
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

	await import("../../Function/Polyfill/Process/Polyfill.ts");

	await import("../../Function/Polyfill/File/Protocol/Shim.ts");

	await import("../../Function/Polyfill/File/System/Polyfill.ts");

	await import("../../Function/Polyfill/IPC/Renderer/Shim.ts");

	await import("../../Function/Polyfill/Child/Process/Polyfill.ts");

	await import("../../Function/Polyfill/Native/Module/Polyfill.ts");

	await import("../../Function/Polyfill/Shared/Process/Proxy.ts");
} catch (_Error: unknown) {}

export default {};
