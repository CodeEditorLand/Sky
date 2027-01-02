/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Installers/LaunchLanguageFeatures.ts: launches the non-fatal language-features installer.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Installers/LaunchLanguageFeatures
 */

import GetServices from "../GetServices.js";

import Invoke from "../../Value/Invoke.js";

import type SkyBridgeInstallSession from "../../Type/SkyBridgeInstallSession.js";

// ---- Language features (hover, completion, definition, ...) ----
// Registers wildcard Monaco providers with the workbench's
// ILanguageFeaturesService registries; each provider forwards to Mountain's
// `language:provide*` IPC bridge, which dispatches to the Cocoon provider
// registered through `vscode.languages.register*Provider`. The installer is
// invoked in every mode, but under native extension-host RPC the generated
// ownership policy yields provider registration to the stock renderer,
// which receives the raw `MainThreadLanguageFeatures.$register*` and
// `$emit*` rows. Only non-native shells register the wildcard fallback
// providers. Non-fatal: a failure leaves language features unavailable and
// boot unaffected.
/** Launches the non-fatal language-features installer. */
export default (Session: SkyBridgeInstallSession): void => {
	void (async () => {
		try {
			await (
				await import("../../../../InstallLanguageFeatures.js")
			).default({
				GetServices,
				Invoke,
				RegisterCleanup: (Cleanup) => Session.Cleanups.push(Cleanup),
			});
		} catch {
			/* non-fatal: language features won't work but boot is unaffected */
		}
	})();
};
