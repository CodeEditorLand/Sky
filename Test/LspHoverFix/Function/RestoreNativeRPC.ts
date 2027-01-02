/**
 * # Sky/Test/LspHoverFix/Function/RestoreNativeRPC.ts: restores the native-RPC global to the value captured at module load.
 *
 * @module Test/LspHoverFix/Function/RestoreNativeRPC
 */

import Global from "../Value/Global.js";

import OriginalNativeRPC from "../Value/OriginalNativeRPC.js";

/** Restore the native-RPC global to the value captured at module load. */
export default (): void => {
	if (OriginalNativeRPC === undefined) {
		delete Global.__LAND_EXTHOST_NATIVE_RPC__;
	} else {
		Global.__LAND_EXTHOST_NATIVE_RPC__ = OriginalNativeRPC;
	}
};
