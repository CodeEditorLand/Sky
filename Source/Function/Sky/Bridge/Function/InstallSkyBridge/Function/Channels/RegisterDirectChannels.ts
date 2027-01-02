/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Channels/RegisterDirectChannels.ts: registers the direct tree-view and native channels before the sub-installers run.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Channels/RegisterDirectChannels
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type SkyBridgeInstallSession from "../../Type/SkyBridgeInstallSession.js";
import HandleNativeOpenExternal from "./HandleNativeOpenExternal.js";
import HandleTreeViewRefresh from "./HandleTreeViewRefresh.js";
import HandleTreeViewResolveDropFileData from "./HandleTreeViewResolveDropFileData.js";
import HandleTreeViewReveal from "./HandleTreeViewReveal.js";
import Register from "./Register.js";

/** Registers the direct tree-view and native channels before the sub-installers run. */
export default async (Session: SkyBridgeInstallSession): Promise<void> => {
	// ---- Tree view reveal ----
	// Registered before the sub-installers: the first registration owns the
	// channel (InstallSimpleRelays still lists TreeViewReveal as a DOM relay;
	// the dedupe guard skips that duplicate).
	await Register(Session, SkyEvent.TreeViewReveal, HandleTreeViewReveal);

	// ---- Tree view refresh ----
	await Register(Session, SkyEvent.TreeViewRefresh, HandleTreeViewRefresh);

	// ---- Tree view drop-file data ----
	await Register(
		Session,

		SkyEvent.TreeViewResolveDropFileData,

		HandleTreeViewResolveDropFileData,
	);

	// ---- Native ----
	await Register(
		Session,
		SkyEvent.NativeOpenExternal,
		HandleNativeOpenExternal,
	);
};
