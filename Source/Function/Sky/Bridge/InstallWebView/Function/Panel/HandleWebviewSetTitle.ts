/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Panel/HandleWebviewSetTitle.ts: handles `sky://webview/setTitle`: relays the DOM mirror and applies the panel or view title.
 *
 * @module Bridge/InstallWebView/Function/Panel/HandleWebviewSetTitle
 */

import { Relay } from "../../../Relay.js";

export default (Payload: any): void => {
	Relay("cel:webview:setTitle", Payload);

	const Handle: string | number =
		Payload?.handle ?? Payload?.viewId ?? "";

	const Title: string = String(Payload?.title ?? Payload?.value ?? "");

	if (!Title) return;

	const Entry = (
		(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ as
			Map<string | number, any> | undefined satisfies
			Map<string | number, any> | undefined
	)?.get(Handle);

	if (!Entry) return;

	try {
		// Panels own their label on the `WebviewInput`; the overlay webview
		// only mirrors it. Prefer the input so the editor tab title changes
		// as well as the iframe title.
		if (typeof Entry?.input?.setWebviewTitle === "function") {
			Entry.input.setWebviewTitle(Title);
		} else {
			const Webview = Entry?.webview ?? Entry;

			if (typeof Webview?.setTitle === "function")
				Webview.setTitle(Title);
		}
	} catch {}
};
