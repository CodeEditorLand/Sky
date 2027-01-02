/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Panel/HandleWebviewSetOptions.ts: handles `sky://webview/setOptions`: relays the DOM mirror and applies options to the parked overlay webview.
 *
 * @module Bridge/InstallWebView/Function/Panel/HandleWebviewSetOptions
 */

import { Relay } from "../../../Relay.js";

export default (Payload: any): void => {
	const Handle: string | number =
		Payload?.handle ?? Payload?.viewId ?? "";

	const Options = Payload?.options ?? Payload;

	Relay("cel:webview:setOptions", Payload);

	if (!Options) return;

	const Registry: Map<string, any> | undefined = (globalThis as any)
		.__CEL_WEBVIEW_VIEWS__;

	const HandleRegistry: Map<string | number, any> | undefined = (
		globalThis as any
	).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ as
		Map<string | number, any> | undefined;

	const Entry =
		(typeof Handle === "string" && Registry?.get(Handle)) ||
		HandleRegistry?.get(Handle);

	if (!Entry) return;

	try {
		const Webview = Entry?.webview ?? Entry;

		if (typeof Webview?.setOptions === "function") {
			Webview.setOptions(Options);
		} else if (Webview) {
			// `IOverlayWebview` (panels and views) exposes the mutable
			// content options as the `contentOptions` setter.
			Webview.contentOptions = Options;
		}
	} catch {
		/* swallow */
	}
};
