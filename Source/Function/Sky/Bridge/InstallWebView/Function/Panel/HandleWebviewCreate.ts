/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Panel/HandleWebviewCreate.ts: handles `sky://webview/create`: materialises or parks the panel create descriptor.
 *
 * @module Bridge/InstallWebView/Function/Panel/HandleWebviewCreate
 */

import { SkyWebViewAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/WebView.js";

import RecordDiagnostic, { DiagnosticEvent } from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import type WebViewRuntime from "../../Type/WebViewRuntime.js";

import type PendingWebViewCreate from "../../Type/PendingWebViewCreate.js";

import MaterializeWebViewPanel from "./MaterializeWebViewPanel.js";

export default (Runtime: WebViewRuntime, Payload: any): void => {
	// Stock `MainThreadWebviewPanels` owns `$createWebviewPanel` under
	// native extension-host RPC; Sky never parks a second panel for it.
	if (SkyWebViewAdapter.NativeExtensionHostOwns()) return;

	const Handle =
		Payload?.handle != null
			? Payload.handle
			: Array.isArray(Payload?.args)
				? Payload.args[0]
				: undefined;

	if (Handle == null) return;

	const ViewType = String(Payload?.viewType ?? Payload?.args?.[1] ?? "");

	const Title = String(
		Payload?.title ?? Payload?.args?.[2] ?? ViewType ?? "",
	);

	// Extension-provided options from `createWebviewPanel(viewType, title, showOptions, options)`.
	// Cocoon's CreateWebviewPanel.ts forwards them as `Payload.options`. These override
	// hardcoded defaults for `retainContextWhenHidden`, `enableFindWidget`, `enableScripts`,
	// and `enableForms` so extensions that explicitly opt-out of context retention
	// (e.g. lightweight stateless panels) aren't forced into the keep-alive path.
	const ExtensionOptions: Record<string, unknown> =
		Payload?.options != null &&
		typeof Payload.options === "object" &&
		!Array.isArray(Payload.options)
			? (Payload.options as Record<string, unknown>)
			: {};

	// `showOptions` from `createWebviewPanel(viewType, title, showOptions,
	// options)`: Mountain sends the 0-based `viewColumn` and `preserveFocus`
	// on the named payload (or in `args[4]` for the legacy positional arm).
	const ShowSource =
		Payload?.preserveFocus !== undefined ||
		Payload?.viewColumn !== undefined
			? {
					preserveFocus: Payload?.preserveFocus,
					viewColumn: Payload?.viewColumn,
				}
			: Payload?.args?.[4] && typeof Payload.args[4] === "object"
				? Payload.args[4]
				: {};

	// Origin must be stable per (viewType, extensionId) for
	// session storage / cookies to stick. Use the viewType as a
	// best-effort stable seed - real extension identity isn't
	// available on the Sky side, so this approximates upstream's
	// `ExtensionKeyedWebviewOriginStore`.
	const Descriptor: PendingWebViewCreate = {
		ExtensionOptions,

		Handle,

		IconPath: Payload?.iconPath ?? undefined,

		Origin: `webview-panel-${ViewType}`,

		PreserveFocus: ShowSource?.preserveFocus === true,

		Title,

		ViewColumn: ShowSource?.viewColumn,

		ViewType,
	};

	const Outcome = MaterializeWebViewPanel(Runtime, Descriptor);

	if (Outcome.Materialized) {
		Runtime.PendingWebViewCreates.delete(Handle);
	} else {
		// Keep the descriptor so a later set-html/reveal retries once the
		// workbench `openWebview` service is available; no fake webview is
		// parked and the pending HTML maps still cache content by handle.
		Runtime.PendingWebViewCreates.set(Handle, Descriptor);
	}

	if (!Runtime.WebViewCreateFirstLogged) {
		Runtime.WebViewCreateFirstLogged = true;

		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`first-create handle=${String(Handle)} viewType=${ViewType} title=${Title} backedBy=${Outcome.Materialized ? "WebviewInput" : `pending(${Outcome.Reason})`}`,

			{
				Source: "InstallWebView.ts:923",
				Tag: "webview-bridge",
			},
		);
	}
};
