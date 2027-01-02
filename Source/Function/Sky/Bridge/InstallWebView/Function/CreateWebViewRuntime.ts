/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/CreateWebViewRuntime.ts: creates the per-install runtime state and dependency ports shared by the webview bridge leaves.
 *
 * @module Bridge/InstallWebView/Function/CreateWebViewRuntime
 */

import type InstallWebViewDependencies from "../Type/InstallWebViewDependencies.js";
import type PendingWebViewCreate from "../Type/PendingWebViewCreate.js";
import type WebViewRuntime from "../Type/WebViewRuntime.js";

/** Creates the per-install runtime state and dependency ports shared by the webview bridge leaves. */
export default (Dependencies: InstallWebViewDependencies): WebViewRuntime => {
	const { ApplyHTMLToWebView } = Dependencies;

	// Per-view pending HTML cache. setHtml notifications can race ahead of
	// the WebviewViewService resolver chain: an extension may set
	// `view.webview.html = "<html>"` inside `resolveWebviewView` before
	// our resolver callback's `Registry.set(ViewID, WebviewView)` runs,
	// or before the workbench's pane is body-visible at all. Without a
	// cache the very first set-html for each view lands on a placeholder
	// or `undefined` and is dropped. Park the html keyed by viewId AND
	// handle so a late resolve can replay it onto the real workbench
	// `IOverlayWebview` via `setHtml(html)`.
	/** Pending webview HTML keyed by viewId. */
	const PendingWebViewHTML = new Map<string, string>();

	/** Pending webview HTML keyed by panel handle. */
	const PendingWebViewHTMLByHandle = new Map<string | number, string>();

	(globalThis as any).__CEL_WEBVIEW_PENDING_HTML__ = PendingWebViewHTML;

	(globalThis as any).__CEL_WEBVIEW_PENDING_HTML_BY_HANDLE__ =
		PendingWebViewHTMLByHandle;

	(globalThis as any).__CEL_WEBVIEW_APPLY_HTML__ = ApplyHTMLToWebView;

	const PendingWebViewCreates = new Map<
		string | number,
		PendingWebViewCreate
	>();

	(globalThis as any).__CEL_WEBVIEW_PENDING_CREATES__ = PendingWebViewCreates;

	return {
		CustomEditorCapabilityHandles: new Map(),

		CustomEditorModels: new Map(),

		CustomEditorResolvers: new Map(),

		CustomEditorSurfaces: new Map(),

		Dependencies,

		PendingWebViewCreates,

		PendingWebViewHTML,

		PendingWebViewHTMLByHandle,

		SerializerResolvers: new Map(),

		WebViewCreateFirstLogged: false,

		WebViewRegisterViewFirstLogged: false,

		WebViewSetHTMLFirstLogged: false,

		WebviewViewResolverDisposables: new Map(),

		WebviewViewResolvers: new Map(),
	};
};
