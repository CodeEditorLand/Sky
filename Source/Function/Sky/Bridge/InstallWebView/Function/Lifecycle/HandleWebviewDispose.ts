/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Lifecycle/HandleWebviewDispose.ts: handles `sky://webview/dispose`: disposes parked panel inputs and drops cached HTML and pending creates.
 *
 * @module Bridge/InstallWebView/Function/Lifecycle/HandleWebviewDispose
 */

import { Relay } from "../../../Relay.js";

import type WebViewRuntime from "../../Type/WebViewRuntime.js";

export default (Runtime: WebViewRuntime, Payload: any): void => {
	const PanelID = Payload?.panelID ?? Payload?.handle ?? "";

	Relay("cel:webview:dispose", { panelID: PanelID });

	if (PanelID === "") return;

	// Mountain's emitters carry the handle as either a number or a
	// string depending on the dispatch path, and the registries were
	// keyed with whatever shape `sky://webview/create` / the
	// register-view resolver saw - try every coercion.
	const HandleKeys: Array<string | number> = [PanelID, String(PanelID)];

	if (Number.isFinite(Number(PanelID))) {
		HandleKeys.push(Number(PanelID));
	}

	try {
		const HandleRegistry: Map<string | number, any> | undefined = (
			globalThis as any
		).__CEL_WEBVIEW_VIEWS_BY_HANDLE__;

		for (const Key of HandleKeys) {
			const Entry = HandleRegistry?.get(Key);

			// Extension called `panel.dispose()`: close the workbench tab
			// as well as dropping the bridge entry. Views are owned by the
			// workbench pane, so only a panel input is disposed here.
			if (Entry?.input && typeof Entry.input.dispose === "function") {
				try {
					Entry.input.dispose();
				} catch {
					/* swallow */
				}
			}

			HandleRegistry?.delete(Key);
		}
	} catch {
		/* non-fatal */
	}

	// Drop the parked HTML for the disposed webview so it doesn't
	// accumulate for the rest of the session. The by-viewId cache is
	// not keyed by handle - reverse-look the viewId up through the
	// resolver registry (the dispose payload itself carries no
	// viewId on the panel path).
	try {
		for (const Key of HandleKeys) {
			Runtime.PendingWebViewHTMLByHandle.delete(Key);

			Runtime.PendingWebViewCreates.delete(Key);
		}

		const ViewID = String(Payload?.viewId ?? "");

		if (ViewID) {
			Runtime.PendingWebViewHTML.delete(ViewID);
		}

		for (const [
			ResolverViewID,

			ResolverHandle,
		] of Runtime.WebviewViewResolvers) {
			if (ResolverHandle === Number(PanelID)) {
				Runtime.PendingWebViewHTML.delete(ResolverViewID);
			}
		}
	} catch {
		/* non-fatal */
	}
};
