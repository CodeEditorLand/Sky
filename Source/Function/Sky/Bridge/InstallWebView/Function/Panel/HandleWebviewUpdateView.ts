/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Panel/HandleWebviewUpdateView.ts: handles `sky://webview/updateView`: relays the DOM mirror and applies title, description and badge.
 *
 * @module Bridge/InstallWebView/Function/Panel/HandleWebviewUpdateView
 */

import { Relay } from "../../../Relay.js";

export default (Payload: any): void => {
	const ViewID: string = String(Payload?.viewId ?? "");

	const Handle: string | number = Payload?.handle ?? "";

	Relay("cel:webview:updateView", Payload);

	if (!ViewID && Handle === "") return;

	// MainThread `$setWebviewViewTitle` / `$setWebviewViewDescription` /
	// `$setWebviewViewBadge` carry the ext-host handle, not the view id;
	// Cocoon's `webview.updateView` notification carries the view id. Look
	// the parked view up through both registries.
	const ParkedView =
		(ViewID &&
			(globalThis as any).__CEL_WEBVIEW_VIEWS__?.get?.(ViewID)) ||
		(Handle !== "" &&
			(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__?.get?.(
				Handle,
			));

	if (!ParkedView) return;

	try {
		if (Payload?.title != null)
			ParkedView.title = String(Payload.title);

		if (Payload?.description != null)
			ParkedView.description = String(Payload.description);

		if (Payload?.badge != null) ParkedView.badge = Payload.badge;
	} catch (_e) {
		/* swallow */
	}
};
