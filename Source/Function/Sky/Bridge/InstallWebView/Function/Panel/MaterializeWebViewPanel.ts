/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Panel/MaterializeWebViewPanel.ts: materialises one parked panel create through the workbench `openWebview` service and wires its events.
 *
 * @module Bridge/InstallWebView/Function/Panel/MaterializeWebViewPanel
 */

import { SkyWebViewAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/WebView.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import type WebViewRuntime from "../../Type/WebViewRuntime.js";

import type PendingWebViewCreate from "../../Type/PendingWebViewCreate.js";

import EncodeWebviewReceivedMessage from "../Codec/EncodeWebviewReceivedMessage.js";

import NotifyForPanel from "../Bridge/NotifyForPanel.js";

import ResolveShowGroup from "./ResolveShowGroup.js";

/**
 * Materialises one parked panel create through the workbench
 * `IWebviewWorkbenchService.openWebview` and wires its events. Returns the
 * failure reason when the panel cannot be created yet so the caller keeps
 * the descriptor pending and reports the cause.
 */
export default (Runtime: WebViewRuntime, Descriptor: PendingWebViewCreate): { Materialized: boolean; Reason: string } => {
	if (SkyWebViewAdapter.NativeExtensionHostOwns()) {
		return { Materialized: false, Reason: "native-stock-owner" };
	}

	if (!Descriptor.ViewType) {
		return { Materialized: false, Reason: "missing-view-type" };
	}

	let WebviewPanels: any;

	try {
		WebviewPanels = ReadCelService<any>(CelServiceKey.WebviewPanels);
	} catch {
		WebviewPanels = undefined;
	}

	if (
		!WebviewPanels ||
		typeof WebviewPanels.openWebview !== "function"
	) {
		return { Materialized: false, Reason: "openWebview-unavailable" };
	}

	const ShowOptions: Record<string, unknown> = {
		preserveFocus: Descriptor.PreserveFocus === true,
	};

	const ShowGroup = ResolveShowGroup(Descriptor.ViewColumn);

	if (ShowGroup !== undefined) ShowOptions["group"] = ShowGroup;

	let RealWebviewInput: any = null;

	let RealOverlayWebview: any = null;

	try {
		const WebviewInput = WebviewPanels.openWebview(
			{
				contentOptions: {
					allowForms:
						Descriptor.ExtensionOptions["enableForms"] !== false,
					allowScripts:
						Descriptor.ExtensionOptions["enableScripts"] !==
						false,
					// localResourceRoots default = no restrictions;
					// extensions populate this via webview.setOptions
					// once they've activated. Leaving it undefined
					// (= unrestricted in upstream) prevents the
					// "blocked extension resource" failure mode on
					// first paint.
					localResourceRoots:
						(Descriptor.ExtensionOptions as any)
							.localResourceRoots ?? undefined,
				},
				extension: undefined,
				// `disableServiceWorker: true` matches the Rest
				// `Rewrite::Shapes::Webview::ServiceWorker::Patch_Service_Worker`
				// transform (applied by `Rewrite::Shapes::Webview::Apply`
				// to the `vs/workbench/contrib/webview/browser/pre/index.html`
				// suffix) that strips SW registration from `pre/index.html`.
				// WKWebView in Tauri refuses to register SWs on
				// `vscode-webview://` so leaving SW enabled stalls
				// the iframe handshake forever.
				options: {
					disableServiceWorker: true,
					// `enableFindWidget` defaults to false in upstream VS Code.
					// Extensions that want the find widget in their webview
					// can pass `enableFindWidget: true` in options.
					enableFindWidget: Boolean(
						Descriptor.ExtensionOptions["enableFindWidget"],
					),
					// Default to retaining DOM when hidden (matches upstream
					// behaviour for most panels). Extensions can override via
					// `options.retainContextWhenHidden: false`.
					retainContextWhenHidden:
						Descriptor.ExtensionOptions[
							"retainContextWhenHidden"
						] !== false,
				},
				origin: Descriptor.Origin,
				providedViewType: Descriptor.ViewType,
				title: Descriptor.Title,
			},

			Descriptor.ViewType,

			Descriptor.Title,

			Descriptor.IconPath,

			ShowOptions,
		);

		RealWebviewInput = WebviewInput ?? null;

		RealOverlayWebview = WebviewInput?.webview ?? null;
	} catch (Error) {
		return {
			Materialized: false,
			Reason: `openWebview-failed: ${Error instanceof Error ? Error.message : String(Error)}`,
		};
	}

	if (
		!RealOverlayWebview ||
		typeof RealOverlayWebview.setHtml !== "function"
	) {
		return {
			Materialized: false,
			Reason: "openWebview-returned-no-webview",
		};
	}

	const Handle = Descriptor.Handle;

	const HandleRegistry: Map<string | number, any> = ((
		globalThis as any
	).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ ??= new Map());

	HandleRegistry.set(Handle, {
		input: RealWebviewInput,
		webview: RealOverlayWebview,
	});

	// Subscribe to the panel webview's events and forward them to
	// the extension via Cocoon's emitter. Without these subscriptions
	// extensions get a non-functional panel: postMessage from the
	// iframe never reaches their `webview.onDidReceiveMessage`
	// listener, `panel.onDidDispose` never fires when the user
	// closes the editor tab, and `panel.onDidChangeViewState`
	// stays silent through every group-change.
	try {
		RealOverlayWebview.onMessage?.((Message: unknown) => {
			const Encoded = EncodeWebviewReceivedMessage(Message);

			NotifyForPanel("webview.message", {
				buffers: Encoded.buffers,
				handle: Handle,
				message: Encoded.message,
			});
		});
	} catch {
		/* swallow */
	}

	// IEditorService-driven viewState pushes. The WebviewInput
	// extends EditorInput, so `onWillDispose` fires when the user
	// closes the tab (or the editor is replaced).
	try {
		RealWebviewInput?.onWillDispose?.(() => {
			NotifyForPanel("webview.dispose", { handle: Handle });

			HandleRegistry.delete(Handle);
		});
	} catch {
		/* swallow */
	}

	// Active / visible tracking: hook IEditorService.onDidActiveEditorChange
	// once globally and route per-handle. We don't have a per-input
	// visibility event; the active-change emitter is the closest
	// approximation upstream's MainThreadWebviewPanels uses too.
	try {
		const EditorService = ReadCelService<any>(CelServiceKey.Editor);

		if (
			EditorService &&
			typeof EditorService.onDidActiveEditorChange === "function"
		) {
			const Subscription = EditorService.onDidActiveEditorChange(
				() => {
					const IsActive =
						EditorService.activeEditor === RealWebviewInput;

					NotifyForPanel("webview.viewState", {
						active: IsActive,
						handle: Handle,
						viewColumn: 1,
						visible: IsActive,
					});
				},
			);

			RealWebviewInput?.onWillDispose?.(() => {
				try {
					Subscription?.dispose?.();
				} catch {
					/* swallow */
				}
			});
		}
	} catch {
		/* swallow */
	}

	// If any HTML arrived BEFORE openWebview returned (race against
	// the extension's `panel.webview.html = "..."` setter that runs
	// inside `createWebviewPanel`), replay it now so first paint
	// doesn't miss.
	try {
		const Pending = Runtime.PendingWebViewHTMLByHandle.get(Handle);

		if (Pending) {
			RealOverlayWebview.setHtml(Pending);
		}
	} catch {
		/* swallow */
	}

	return { Materialized: true, Reason: "WebviewInput" };
};
