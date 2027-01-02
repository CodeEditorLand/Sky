/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Installers/LaunchInlineCompletions.ts: launches the non-fatal inline-completions installer.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Installers/LaunchInlineCompletions
 */

import GetServices from "../GetServices.js";

import Invoke from "../../Value/Invoke.js";

import type SkyBridgeInstallSession from "../../Type/SkyBridgeInstallSession.js";

// ---- Inline completions (Copilot / Roo ghost text) ----
// Registers a Land InlineCompletionsProvider with Monaco's
// ILanguageFeaturesService that forwards requests to Mountain, which
// forwards to Cocoon's registered
// `vscode.languages.registerInlineCompletionItemProvider` providers.
// The installer is invoked in every mode, but under native extension-host
// RPC the generated ownership policy yields provider registration to the
// stock renderer, which receives the raw
// `MainThreadLanguageFeatures.$registerInlineCompletionsSupport` row.
// Only non-native shells register the wildcard fallback provider.
// Non-fatal: a failure leaves ghost text unavailable and boot unaffected.
/** Launches the non-fatal inline-completions installer. */
export default (Session: SkyBridgeInstallSession): void => {
	void (async () => {
		try {
			await (
				await import("../../../../InstallInlineCompletions.js")
			).default({
				GetServices,
				Invoke,
				RegisterCleanup: (Cleanup) => Session.Cleanups.push(Cleanup),
			});
		} catch {
			/* non-fatal: inline ghost text won't work but boot is unaffected */
		}
	})();
};
