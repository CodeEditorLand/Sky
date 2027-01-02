/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Serializer/HandleWebviewUnregisterSerializer.ts: handles `sky://webview/unregisterSerializer`: releases the broker claim and disposes the panel resolver.
 *
 * @module Bridge/InstallWebView/Function/Serializer/HandleWebviewUnregisterSerializer
 */

import { GlobalProviderRegistrationBroker } from "@codeeditorland/common/Generated/ProviderRegistration/ProviderRegistration.js";

import { SkyWebViewAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/WebView.js";

import { Relay } from "../../../Relay.js";

import type WebViewRuntime from "../../Type/WebViewRuntime.js";

export default (Runtime: WebViewRuntime, Payload: any): void => {
	Relay("cel:webview:unregisterSerializer", Payload);

	if (SkyWebViewAdapter.NativeExtensionHostOwns()) return;

	const ViewType = String(Payload?.viewType ?? "");

	if (!ViewType) return;

	GlobalProviderRegistrationBroker.ReleaseWebview(
		`serializer:${ViewType}`,
	);

	try {
		Runtime.SerializerResolvers.get(ViewType)?.dispose?.();
	} catch {
		/* swallow */
	}

	Runtime.SerializerResolvers.delete(ViewType);
};
