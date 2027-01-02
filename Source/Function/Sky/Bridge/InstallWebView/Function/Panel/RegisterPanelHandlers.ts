/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Panel/RegisterPanelHandlers.ts: registers the eight webview panel and message channels.
 *
 * @module Bridge/InstallWebView/Function/Panel/RegisterPanelHandlers
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type WebViewRuntime from "../../Type/WebViewRuntime.js";

import HandleWebviewCreate from "./HandleWebviewCreate.js";

import HandleWebviewSetHTML from "./HandleWebviewSetHTML.js";

import HandleWebviewSetTitle from "./HandleWebviewSetTitle.js";

import HandleWebviewSetIconPath from "./HandleWebviewSetIconPath.js";

import HandleWebviewUpdateView from "./HandleWebviewUpdateView.js";

import HandleWebviewSetOptions from "./HandleWebviewSetOptions.js";

import HandleWebviewPostMessage from "./HandleWebviewPostMessage.js";

import HandleWebviewMessage from "./HandleWebviewMessage.js";

export default async (Runtime: WebViewRuntime): Promise<void> => {
	const Register = Runtime.Dependencies.Register;

	await Register(SkyEvent.WebviewCreate, (Payload: any) =>
		HandleWebviewCreate(Runtime, Payload),
	);

	// Extension-initiated webview content updates. The canonical channel
	// is the kebab-case `sky://webview/set-html` (see `SkyEvent.ts` for
	// the single source of truth). The earlier camelCase fan-out over
	// `setTitle`/`setIconPath`/`setHtml` had no matching Mountain emitter
	// for the first two, and the third is covered by `SkyEvent.WebviewSetHTML`.
	//
	// Webview-view html-bridge: when a Cocoon-side
	// `resolveWebviewView` callback sets `view.webview.html = X`,
	// `WindowNamespace.ts:WebviewViewBuilders` fires
	// `webview.setHtml` notification with `{handle, viewId, html}`.
	// Mountain's `WebviewLifecycle.rs` re-emits as `sky://webview/set-html`.
	// Look up the parked workbench `WebviewView` (pinned by
	// `sky://webview/registerView` listener at registration time) by
	// viewId and apply the html to its real `webview.html` setter so
	// the panel paints. Falls back to `cel:webview:set-html` DOM event
	// for any Sky-side observer that wants the raw payload.
	await Register(SkyEvent.WebviewSetHTML, (Payload: any) =>
		HandleWebviewSetHTML(Runtime, Payload),
	);

	// Webview-view metadata: Cocoon `view.title = X` / `view.description
	// = X` / `view.badge = X` setters fire `webview.updateView`.
	// `webview.setTitle` - extension set webview panel title via
	// `panel.title = "..."`. Forward to the parked overlay if available.
	await Register(SkyEvent.WebviewSetTitle, HandleWebviewSetTitle);

	// `webview.setIconPath` - extension set webview panel icon.
	await Register(SkyEvent.WebviewSetIconPath, HandleWebviewSetIconPath);

	// `webview.updateView` notification with `{handle, viewId, title,
	// description, badge}`. Apply each non-null field to the parked
	// workbench `WebviewView`. `null` is the proxy's "explicitly unset"
	// wire form (TS undefined doesn't survive JSON), so treat null as
	// no-change.
	await Register(SkyEvent.WebviewUpdateView, HandleWebviewUpdateView);

	// Webview options: `webview.setOptions` notification (via WebviewLifecycle)
	// and `webview.setOptions` sendRequest (via Webview.rs effect). Both now
	// emit `sky://webview/setOptions`. Applies `enableScripts`, `enableForms`,
	// `localResourceRoots` etc. to the parked overlay webview.
	await Register(SkyEvent.WebviewSetOptions, HandleWebviewSetOptions);

	// Webview-view post-message bridge: Cocoon `view.webview.postMessage(msg)`
	// fires `webview.postMessage` notification with `{handle, viewId,
	// message}`. This listener relays a `cel:webview:post-message` DOM
	// event regardless, then forwards into the parked workbench view's
	// webview when a viewId or handle match exists.
	await Register(SkyEvent.WebviewPostMessage, HandleWebviewPostMessage);

	// Legacy `webview.postMessage` notification: Mountain's
	// `SkyEmit::WebviewPostMessage` emits `sky://webview/message` with
	// `{ method, panelID, params }`; `params` is the message. Post it into the
	// parked panel so the iframe receives it through the same path as the
	// kebab-case `post-message` channel.
	await Register(SkyEvent.WebviewMessage, HandleWebviewMessage);
};
