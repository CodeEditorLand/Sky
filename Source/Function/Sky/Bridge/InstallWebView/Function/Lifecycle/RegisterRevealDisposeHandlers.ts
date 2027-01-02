/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Lifecycle/RegisterRevealDisposeHandlers.ts: registers the webview reveal and dispose channels.
 *
 * @module Bridge/InstallWebView/Function/Lifecycle/RegisterRevealDisposeHandlers
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type WebViewRuntime from "../../Type/WebViewRuntime.js";

import HandleWebviewReveal from "./HandleWebviewReveal.js";

import HandleWebviewDispose from "./HandleWebviewDispose.js";

export default async (Runtime: WebViewRuntime): Promise<void> => {
	const Register = Runtime.Dependencies.Register;

	// ---- Webview reveal ----
	// `webview.reveal` - extension called `panel.reveal(viewColumn, preserveFocus)`.
	// Bring the webview panel into view via the parked WebviewInput or view service.
	await Register(SkyEvent.WebviewReveal, (Payload: any) =>
		HandleWebviewReveal(Runtime, Payload),
	);

	// ---- Webview dispose ----
	// Mountain emits `sky://webview/dispose` from DisposeWebviewPanel.rs,
	// WebviewDispose.rs, and the WebviewDispose gRPC notification when an
	// extension calls `panel.dispose()`. Drop the handle registry entry and
	// pending HTML so stale DOM nodes and cached HTML do not accumulate.
	await Register(SkyEvent.WebviewDispose, (Payload: any) =>
		HandleWebviewDispose(Runtime, Payload),
	);
};
