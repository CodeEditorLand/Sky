/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Serializer/RegisterSerializerHandlers.ts: registers the webview panel serializer registration and unregistration channels.
 *
 * @module Bridge/InstallWebView/Function/Serializer/RegisterSerializerHandlers
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type WebViewRuntime from "../../Type/WebViewRuntime.js";

import HandleWebviewRegisterSerializer from "./HandleWebviewRegisterSerializer.js";

import HandleWebviewUnregisterSerializer from "./HandleWebviewUnregisterSerializer.js";

export default async (Runtime: WebViewRuntime): Promise<void> => {
	const Register = Runtime.Dependencies.Register;

	// ---- Webview panel serializers ----
	// `$registerSerializer`/`$unregisterSerializer` are MainThreadWebviewPanels
	// calls from the ext host. Mountain forwards them as the kebab-case channels
	// below; registering a workbench resolver makes the restored WebviewInput
	// call back into the ext host with `webview.deserialize`.
	await Register(SkyEvent.WebviewRegisterSerializer, (Payload: any) =>
		HandleWebviewRegisterSerializer(Runtime, Payload),
	);

	await Register(SkyEvent.WebviewUnregisterSerializer, (Payload: any) =>
		HandleWebviewUnregisterSerializer(Runtime, Payload),
	);
};
