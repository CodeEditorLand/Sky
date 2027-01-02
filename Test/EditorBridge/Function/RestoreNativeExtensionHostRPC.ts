/**
 * # Sky/Test/EditorBridge/Function/RestoreNativeExtensionHostRPC.ts: restores the native extension-host RPC global to the value captured at module load.
 *
 * @module Test/EditorBridge/Function/RestoreNativeExtensionHostRPC
 */

import Global from "../Value/NativeExtensionHostRPCGlobal.js";

import OriginalNativeExtensionHostRPC from "../Value/OriginalNativeExtensionHostRPC.js";

/** Restore the native extension-host RPC global to the value captured at module load. */
export default (): void => {
	if (OriginalNativeExtensionHostRPC === undefined)
		delete Global.__LAND_EXTHOST_NATIVE_RPC__;
	else Global.__LAND_EXTHOST_NATIVE_RPC__ = OriginalNativeExtensionHostRPC;
};
