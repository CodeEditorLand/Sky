/**
 * # Sky/Test/LspHoverFix/Value/Global.ts: shared typed `globalThis` view carrying the native extension-host RPC global.
 *
 * @module Test/LspHoverFix/Value/Global
 */

/** Shared `globalThis` view carrying the `__LAND_EXTHOST_NATIVE_RPC__` flag. */
export default globalThis as unknown as {
	__LAND_EXTHOST_NATIVE_RPC__?: unknown;
};
