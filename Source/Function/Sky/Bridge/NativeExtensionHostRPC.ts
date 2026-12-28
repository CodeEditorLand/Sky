/**
 * # Element/Sky/Source/Function/Sky/Bridge/NativeExtensionHostRPC.ts: single reader of the native extension-host RPC mode.
 *
 * ## Contract
 *
 * - `IsNativeExtensionHostRPC()` returns whether Wind installed the native
 *   Cocoon-backed extension-host RPC (`window.vscode` plus the MessagePort
 *   relay). Wind's `Preload`/`Install` set
 *   `globalThis.__LAND_EXTHOST_NATIVE_RPC__ = true` at runtime after that
 *   install succeeds. Cocoon intercepts every `MainThread*` RPC and relays it
 *   to Mountain, so the stock renderer `MainThread*` implementations never
 *   receive those calls and Sky's bridge installers must keep feeding the
 *   workbench in every mode. The only remaining caller is `InstallCommands`,
 *   which in native-RPC mode leaves fire-and-forget `sky://command/execute`
 *   payloads to Rest's IPCRenderer bridge and owns only round-trip payloads
 *   (`RequestIdentifier`) so each request executes exactly once.
 * - `__LAND_EXTHOST_NATIVE_RPC__` is a build-time define emitted by
 *   `astro.config.ts` as the literal `false` when no emitted page can load
 *   Wind's preload (`Browser`/`Node` shells, bundled browser/sessions/workbench
 *   pages, non-electron manifests). The guarded command-execute branch then
 *   folds away. In Tauri/Electron/BrowserProxy/manifest-electron builds the define is
 *   absent and the runtime global is read unchanged, so a preload that failed
 *   to load still falls back to the legacy shims.
 *
 * ## Limits
 *
 * - A `true` define is never emitted: the flag is set by Wind at runtime only
 *   after its preload/install succeeds, so only the "cannot be native RPC"
 *   case is build-known. Tests and unbundled Node imports read the global.
 */

declare const __LAND_EXTHOST_NATIVE_RPC__: boolean | undefined;

/** Whether the native Cocoon-backed extension-host RPC is active in this page. */
export const IsNativeExtensionHostRPC = (): boolean => {
	if (typeof __LAND_EXTHOST_NATIVE_RPC__ !== "undefined") {
		return __LAND_EXTHOST_NATIVE_RPC__ === true;
	}

	try {
		return (
			(
				globalThis as unknown as {
					__LAND_EXTHOST_NATIVE_RPC__?: unknown;
				}
			).__LAND_EXTHOST_NATIVE_RPC__ === true
		);
	} catch {
		return false;
	}
};
