/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/View/HandleWebviewUnregisterView.ts: handles `sky://webview/unregisterView`: disposes the resolver, releases the broker claim and drops parked entries.
 *
 * @module Bridge/InstallWebView/Function/View/HandleWebviewUnregisterView
 */

import { GlobalProviderRegistrationBroker } from "@codeeditorland/common/Generated/ProviderRegistration/ProviderRegistration.js";

import { Relay } from "../../../Relay.js";

import type WebViewRuntime from "../../Type/WebViewRuntime.js";

export default (Runtime: WebViewRuntime, Payload: any): void => {
	const Args = Array.isArray(Payload?.args) ? Payload.args : [];

	const HandleArg = Args[0] ?? Payload?.handle;

	const Handle =
		HandleArg != null && typeof HandleArg !== "object"
			? HandleArg
			: undefined;

	const ViewID: string = String(
		Payload?.viewId ??
			Payload?.viewType ??
			(typeof Args[1] === "string" ? Args[1] : ""),
	);

	if (ViewID) {
		Runtime.WebviewViewResolvers.delete(ViewID);

		GlobalProviderRegistrationBroker.ReleaseWebview(ViewID);

		try {
			Runtime.WebviewViewResolverDisposables.get(ViewID)?.dispose?.();
		} catch {
			/* swallow */
		}

		Runtime.WebviewViewResolverDisposables.delete(ViewID);

		try {
			(globalThis as any).__CEL_WEBVIEW_VIEWS__?.delete?.(ViewID);
		} catch {
			/* swallow */
		}

		Runtime.PendingWebViewHTML.delete(ViewID);
	}

	if (Handle != null && Handle !== "") {
		try {
			(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__?.delete?.(
				Handle,
			);
		} catch {
			/* swallow */
		}
	}

	Relay("cel:webview:unregisterView", {
		handle: Handle,
		payload: Payload,
		viewId: ViewID,
	});
};
