/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Value/SkyBridgeState.ts: module-level mutable bridge state singleton shared by the bridge leaves.
 *
 * @module Bridge/Function/InstallSkyBridge/Value/SkyBridgeState
 */

import CreateSkyBridgeState from "../Function/CreateSkyBridgeState.js";

/** Module-level mutable bridge state shared by the install pass, tree-view helpers and diagnostics. */
export default CreateSkyBridgeState();
