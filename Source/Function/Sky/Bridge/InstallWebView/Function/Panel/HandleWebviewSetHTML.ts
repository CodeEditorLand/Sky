/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Panel/HandleWebviewSetHTML.ts: handles `sky://webview/set-html`: caches HTML, retries pending creates and applies it to the parked view.
 *
 * @module Bridge/InstallWebView/Function/Panel/HandleWebviewSetHTML
 */

import { SystemClock } from "@codeeditorland/common/Target/Function/Clock.js";
import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { Relay } from "../../../Relay.js";
import type WebViewRuntime from "../../Type/WebViewRuntime.js";
import RetryPendingWebViewCreate from "./RetryPendingWebViewCreate.js";

export default (Runtime: WebViewRuntime, Payload: any): void => {
	const { ApplyHTMLToWebView } = Runtime.Dependencies;

	// Mountain's Effect-dispatcher path emits the payload directly
	// from Cocoon's `{ handle, viewId, html }` (webview-view path)
	// or translated `{ method, handle, html, args }` (panel path).
	// Both shapes are accepted - read every viable key, then resolve
	// a view by viewId first (most common), then fall back to a
	// handle→view registry lookup so panel-mode webviews still get
	// their html applied.
	const ViewID: string = String(Payload?.viewId ?? "");

	const Handle: string | number =
		Payload?.handle != null ? Payload.handle : "";

	const HTMLString: string = String(Payload?.html ?? Payload?.value ?? "");

	Relay("cel:webview:set-html", Payload);

	// Always cache so a late resolve can replay - even if a parked
	// view was found, the resolver may build a fresh proxy on
	// re-attach and we want the latest html available.
	if (ViewID) {
		Runtime.PendingWebViewHTML.set(ViewID, HTMLString);
	}

	if (Handle !== "") {
		Runtime.PendingWebViewHTMLByHandle.set(Handle, HTMLString);
	}

	// A panel create parked while `openWebview` was unavailable is retried
	// now that the workbench service may have appeared; the freshly parked
	// overlay then receives the HTML below.
	if (Handle !== "") RetryPendingWebViewCreate(Runtime, Handle);

	const Registry: Map<string, any> | undefined = (globalThis as any)
		.__CEL_WEBVIEW_VIEWS__;

	const HandleRegistry: Map<string | number, any> | undefined = (
		globalThis as any
	).__CEL_WEBVIEW_VIEWS_BY_HANDLE__;

	const ParkedView =
		(ViewID && Registry?.get(ViewID)) ||
		(Handle !== "" && HandleRegistry?.get(Handle));

	const Applied = ApplyHTMLToWebView(ParkedView, HTMLString);

	// One-time confirmation log for the FIRST set-html that arrives.
	// Tells us at-a-glance whether the bridge sees the kebab-case
	// channel + canonicalised payload AND which apply-strategy hit.
	if (!Runtime.WebViewSetHTMLFirstLogged) {
		Runtime.WebViewSetHTMLFirstLogged = true;

		// Snapshot the first 320 chars + the first <script src=...>
		// match so log dissection can tell at-a-glance whether
		// Roo's HTML actually carries its bundle reference. Strip
		// nonces from the snapshot since they vary per-resolve and
		// would defeat string-matching across runs. The script-src
		// tag is the single most informative data point on a paint
		// failure: if the workbench wrote html but the iframe's
		// React app never mounted, the script src tells us whether
		// the bundle URL resolves to an extension asset or to a
		// 404 / sourcemap-probe placeholder.
		const Snapshot = HTMLString.slice(0, 320).replace(
			/nonce="[^"]+"/g,

			'nonce="..."',
		);

		const ScriptMatch = HTMLString.match(
			/<script[^>]+src=["']([^"']+)["']/,
		);

		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`first-set-html viewId=${ViewID} handle=${String(Handle)} htmlLen=${HTMLString.length} parkedViewFound=${!!ParkedView} applied=${Applied} hasRegistry=${!!Registry} hasHandleRegistry=${!!HandleRegistry} scriptSrc=${ScriptMatch?.[1] ?? "<none>"} snapshot=${JSON.stringify(Snapshot)}`,

			{
				Source: "InstallWebView.ts:1019",
				Tag: "webview-bridge",
			},
		);

		// Store globally so the debug server /eval can query it
		(globalThis as any).__CEL_LAST_SET_HTML_INFO__ = {
			applied: Applied,

			handle: Handle,

			hasHandleRegistry: !!HandleRegistry,

			hasRegistry: !!Registry,

			htmlLen: HTMLString.length,

			parkedViewFound: !!ParkedView,

			scriptSrc: ScriptMatch?.[1] ?? "<none>",

			ts: SystemClock.WallMillis(),

			viewId: ViewID,
		};
	}

	// Also store on EVERY set-html (not just first)
	(globalThis as any).__CEL_LATEST_SET_HTML_INFO__ = {
		applied: Applied,

		handle: Handle,

		hasHandleRegistry: !!HandleRegistry,

		hasRegistry: !!Registry,

		htmlLen: HTMLString.length,

		parkedViewFound: !!ParkedView,

		scriptSrc: "<none> (not in scope)",

		ts: SystemClock.WallMillis(),

		viewId: ViewID,
	};
};
