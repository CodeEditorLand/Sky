/**
 * # Sky/Test/LspHoverFix/Function/ResetBeforeEach.ts: resets the native-RPC global and ext-host relay state before each test.
 *
 * @module Test/LspHoverFix/Function/ResetBeforeEach
 */

import ResetExtHostState from "./ResetExtHostState.js";

import RestoreNativeRPC from "./RestoreNativeRPC.js";

/** Reset the native-RPC global and the ext-host relay state before each test. */
export default (): void => {
	RestoreNativeRPC();

	ResetExtHostState();
};
