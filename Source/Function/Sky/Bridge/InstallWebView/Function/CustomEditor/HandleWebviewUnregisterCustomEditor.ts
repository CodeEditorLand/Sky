/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/CustomEditor/HandleWebviewUnregisterCustomEditor.ts: handles `sky://webview/unregisterCustomEditor`: disposes one capability or all registered capabilities.
 *
 * @module Bridge/InstallWebView/Function/CustomEditor/HandleWebviewUnregisterCustomEditor
 */

import { SkyWebViewAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/WebView.js";
import { Relay } from "../../../Relay.js";
import type WebViewRuntime from "../../Type/WebViewRuntime.js";

export default (Runtime: WebViewRuntime, Payload: any): void => {
	Relay("cel:webview:unregisterCustomEditor", Payload);

	if (SkyWebViewAdapter.NativeExtensionHostOwns()) return;

	try {
		const Args: unknown[] = Array.isArray(Payload?.args)
			? Payload.args
			: [];

		// `$unregisterEditorProvider(viewType)` carries the view type;
		// Cocoon's `webview.unregisterCustomEditor` may carry only a
		// handle. Dispose the matching capability when the view type is
		// known and fall back to dispose-all on shutdown.
		const ViewType: string = String(
			Payload?.viewType ??
				(typeof Args[0] === "string" && Args[0].length > 0
					? Args[0]
					: undefined) ??
				"",
		);

		if (ViewType) {
			try {
				Runtime.CustomEditorCapabilityHandles.get(
					ViewType,
				)?.dispose?.();
			} catch {}

			Runtime.CustomEditorCapabilityHandles.delete(ViewType);

			try {
				Runtime.CustomEditorResolvers.get(ViewType)?.dispose?.();
			} catch {}

			Runtime.CustomEditorResolvers.delete(ViewType);

			return;
		}

		for (const [, Disposable] of Runtime.CustomEditorCapabilityHandles) {
			try {
				Disposable?.dispose?.();
			} catch {}
		}

		Runtime.CustomEditorCapabilityHandles.clear();

		for (const [, Disposable] of Runtime.CustomEditorResolvers) {
			try {
				Disposable?.dispose?.();
			} catch {}
		}

		Runtime.CustomEditorResolvers.clear();
	} catch {}
};
