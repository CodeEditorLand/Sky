/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/InstallSkyBridge.ts: installs the `sky://` event bridge once; idempotent entry point.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/InstallSkyBridge
 */

import ResolveLandDisabled from "./ResolveLandDisabled.js";

import InstallSkyBridgeOnce from "./InstallSkyBridgeOnce.js";

import SkyBridgeState from "../Value/SkyBridgeState.js";

/**
 * Install all `sky://` event listeners. Call this after the VS Code
 * workbench has loaded (so `__CEL_WORKBENCH__` is available).
 *
 * Idempotent: multiple calls (Astro view-transition, Tauri webview reload,
 * dev HMR re-import) attach the listener set once, and concurrent calls
 * share the in-flight install.
 */
export default async (): Promise<void> => {
	if (ResolveLandDisabled()) {
		try {
			if (typeof process !== "undefined" && process.stdout) {
				process.stdout.write(
					"[SkyBridge] Disable=true: Land bridges SKIPPED (no sky://* listeners registered, no command/scm/webview handlers wired)\n",
				);
			}
		} catch {
			/* no-op */
		}

		SkyBridgeState.Installed = true;

		return;
	}

	if (SkyBridgeState.Installed) {
		return;
	}

	if (SkyBridgeState.InstallPromise) {
		return SkyBridgeState.InstallPromise;
	}

	const Pending = (async () => {
		try {
			await InstallSkyBridgeOnce();

			SkyBridgeState.Installed = true;
		} finally {
			SkyBridgeState.InstallPromise = null;
		}
	})();

	SkyBridgeState.InstallPromise = Pending;

	return Pending;
};
