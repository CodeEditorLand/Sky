/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Cleanup/InstallCleanupHook.ts: installs the pagehide cleanup hook that unlistens every registered channel.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Cleanup/InstallCleanupHook
 */

import type SkyBridgeInstallSession from "../../Type/SkyBridgeInstallSession.js";

// Cleanup helper (call on Tauri window close). During `pagehide` the
// document is being torn down, so the async fetch-based IPC transport is
// aborted by navigation; each unlisten would warn and fall back. Tell the
// Tauri IPC script (ipc-protocol.js) to use the synchronous postMessage
// transport for this pass so the unlisten commands are delivered without
// a warning per listener.
/** Installs the pagehide cleanup hook that unlistens every registered channel. */
export default (Session: SkyBridgeInstallSession): void => {
	(window as any).__CEL_SKY_BRIDGE_CLEANUP__ = () => {
		const Host = window as any;

		const Previous = Host.__LAND_FORCE_POSTMESSAGE_IPC__;

		Host.__LAND_FORCE_POSTMESSAGE_IPC__ = true;

		try {
			for (const Cleanup of Session.Cleanups.splice(0)) {
				try {
					Cleanup();
				} catch {
					/* one failing cleanup must not skip the remaining unlistens */
				}
			}
		} finally {
			Host.__LAND_FORCE_POSTMESSAGE_IPC__ = Previous;
		}
	};

	window.addEventListener(
		"pagehide",

		() => {
			(window as any).__CEL_SKY_BRIDGE_CLEANUP__?.();
		},

		{ once: true },
	);
};
