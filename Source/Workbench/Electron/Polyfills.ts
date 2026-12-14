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
	// The polyfills live in `Element/Output/Source/Polyfill/*`, and this
	// imports that **source**. It used to import
	// `@codeeditorland/output/Configuration/Polyfill/*.js` - the output of an
	// esbuild step that no longer runs, so the path resolved only on a machine
	// where an old build had left the directory behind and never on a clean
	// clone. A consumer that imports another component's build product is
	// reading a file nobody promises to write; a consumer that imports its
	// source is reading a file the repository holds.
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
