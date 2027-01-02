/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/View/RegisterViewHandlers.ts: registers the webview view registration and unregistration channels.
 *
 * @module Bridge/InstallWebView/Function/View/RegisterViewHandlers
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type WebViewRuntime from "../../Type/WebViewRuntime.js";

import HandleWebviewRegisterView from "./HandleWebviewRegisterView.js";

import HandleWebviewUnregisterView from "./HandleWebviewUnregisterView.js";

export default async (Runtime: WebViewRuntime): Promise<void> => {
	const Register = Runtime.Dependencies.Register;

	// ---- Webview views (sidebar/panel webview content) ----
	// `vscode.window.registerWebviewViewProvider(viewId, provider)` from
	// an extension flows: Cocoon `WindowNamespace.ts:883` issues
	// `webview.registerView` RPC → Mountain
	// `Track/Effect/CreateEffectForRequest/Webview/Matches.rs` matches the
	// method, emits `sky://webview/registerView` with payload
	// `{ method, handle, args: [Handle, ViewID] }`. Without a Sky
	// listener the registration is invisible to the workbench's
	// `IWebviewViewService` registry, so when the user clicks an
	// extension's activity-bar icon the panel sits empty - the
	// resolver chain never fires. Register a workbench resolver here
	// that, when the workbench calls `resolve(webview, ct)`, posts a
	// `webview.resolveView` reverse-RPC back through Cocoon's
	// `RequestRoutingHandler.ts:294` which fans out to
	// `Provider.resolveWebviewView(view, ctx)` and the extension
	// populates `view.webview.html`.
	await Register(SkyEvent.WebviewRegisterView, (Payload: any) =>
		HandleWebviewRegisterView(Runtime, Payload),
	);

	await Register(SkyEvent.WebviewUnregisterView, (Payload: any) =>
		HandleWebviewUnregisterView(Runtime, Payload),
	);
};
