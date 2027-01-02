/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Bridge/MountainEffect.ts: runs one Mountain Track effect through the `DispatchFrontendCommand` Tauri command.
 *
 * @module Bridge/InstallWebView/Function/Bridge/MountainEffect
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import type WebViewRuntime from "../../Type/WebViewRuntime.js";

// Runs one Mountain Track effect through the `DispatchFrontendCommand`
// Tauri command. Custom-editor operations use the `webview.customEditor.*`
// effect family instead of `cocoon:request` so Mountain's
// `CustomEditorProvider` state (provider registry, document phase, edit
// list, dirty/save flags) is updated on the same path that proxies to the
// extension host. Returns `undefined` on failure.
export default async (
	Runtime: WebViewRuntime,
	Method: string,
	Argument: unknown,
): Promise<any> => {
	const { Invoke } = Runtime.Dependencies;

	try {
		return await Invoke("DispatchFrontendCommand", {
			Argument,

			Command: Method,

			argument: Argument,

			command: Method,
		});
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[SkyBridge] ${Method} failed`,

			{
				Detail: Error instanceof Error ? Error.message : String(Error),
				Source: "InstallWebView.ts:564",
				Tag: "sky-bridge",
			},
		);

		return undefined;
	}
};
