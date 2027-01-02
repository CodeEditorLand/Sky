/**
 * # Sky/Test/EditorBridge/Value/NativeExtensionHostRPCGlobal.ts: shared typed globalThis view carrying the native extension-host RPC flag.
 *
 * @module Test/EditorBridge/Value/NativeExtensionHostRPCGlobal
 */

/** Shared `globalThis` view carrying the `__LAND_EXTHOST_NATIVE_RPC__` flag. */
export default globalThis as unknown as {
	__LAND_EXTHOST_NATIVE_RPC__?: unknown;
};
