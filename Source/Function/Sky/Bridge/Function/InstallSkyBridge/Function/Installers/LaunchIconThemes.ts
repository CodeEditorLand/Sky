/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Installers/LaunchIconThemes.ts: launches the non-fatal shipped icon-theme fallback installer.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Installers/LaunchIconThemes
 */

import GetServices from "../GetServices.js";

// ---- Shipped icon themes ----
// Implementation in `Bridge/InstallIconThemes.ts`. Registers the built-in
// file/product icon theme contributions directly when the extension
// registry is empty, so Explorer/tab file icons and product icons do not
// depend on built-in extension discovery. Non-fatal: a failure leaves the
// normal extension-contributed path untouched.
/** Launches the non-fatal shipped icon-theme fallback installer. */
export default (): void => {
	void (async () => {
		try {
			await (
				await import("../../../../InstallIconThemes.js")
			).default({ GetServices });
		} catch {
			/* non-fatal: icon themes stay on the extension-contributed path */
		}
	})();
};
