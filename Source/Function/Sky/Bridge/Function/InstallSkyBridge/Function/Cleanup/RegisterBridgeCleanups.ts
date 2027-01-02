/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Cleanup/RegisterBridgeCleanups.ts: registers the tree-view, output-channel and service-gate cleanup hooks.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Cleanup/RegisterBridgeCleanups
 */

import { DisposeServiceGates } from "../../../../ServiceReadiness.js";

import InstallTreeViewDOM from "../TreeView/InstallTreeViewDOM.js";

import type SkyBridgeInstallSession from "../../Type/SkyBridgeInstallSession.js";

import SkyBridgeState from "../../Value/SkyBridgeState.js";

/** Registers the tree-view, output-channel and service-gate cleanup hooks. */
export default (Session: SkyBridgeInstallSession): void => {
	// Tree-view DOM half: the `cel:tree-view:create` payload carries the
	// `$registerTreeViewDataProvider` options (drag/drop mime types,
	// hasHandleDrag/hasHandleDrop, toolbar flags). Install this listener
	// before the sub-installers so it runs before `InstallTreeView`'s
	// listener and the controller/options are set before the data provider.
	Session.Cleanups.push(InstallTreeViewDOM());

	// Drop-file bytes live only while their `tree.handleDrop` request runs;
	// clear any entry left by an interrupted drop when the bridge tears down.
	Session.Cleanups.push(() => SkyBridgeState.TreeViewDropFiles.clear());

	// Output-channel descriptors and buffers are bridge-session state: clear the
	// registry and reset the hydrated buffer map when the bridge tears down.
	Session.Cleanups.push(() => {
		SkyBridgeState.RegisteredOutputChannels.clear();

		SkyBridgeState.OutputChannels.clear();

		SkyBridgeState.OutputChannels = new Map<string, string[]>();
	});

	// Release every shared service-readiness gate (timers, queued payloads and
	// ready-event listeners) when the bridge tears down.
	Session.Cleanups.push(() => DisposeServiceGates());
};
