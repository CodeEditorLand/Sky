/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView.ts: bridges webview panel, view and custom-editor channels to the workbench webview services.
 *
 * @module Bridge/InstallWebView
 *
 * ## Contract
 *
 * - Registers handlers for `WebviewCreate`, `WebviewSetHTML`, `WebviewSetTitle`, `WebviewSetIconPath`, `WebviewUpdateView`, `WebviewSetOptions`, `WebviewPostMessage`, `WebviewMessage`, `WebviewRegisterView`, `WebviewUnregisterView`, `WebviewReveal`, `WebviewDispose`, `WebviewRegisterCustomEditor` and `WebviewUnregisterCustomEditor`.
 * - `WebviewCreate` reads `{ handle, viewType, title, options, iconPath }` or positional `args`, tries `__CEL_SERVICES__.WebviewPanels.openWebview` with origin `webview-panel-${ViewType}` and the payload icon as its fourth argument, stores `{ input, webview }` in `__CEL_WEBVIEW_VIEWS_BY_HANDLE__`, wires `onMessage` → `cocoon:notify` `webview.message`, `onWillDispose` → `webview.dispose`, active-editor changes → `webview.viewState`, and replays pending HTML; on failure stores a placeholder `{ _isPlaceholder: true, _pendingHtml }` with `html` getter/setter.
 * - `WebviewSetHTML` relays `cel:webview:set-html`, caches HTML by viewId and handle in `__CEL_WEBVIEW_PENDING_HTML__`/`__CEL_WEBVIEW_PENDING_HTML_BY_HANDLE__`, and applies it through `ApplyHTMLToWebView` to a parked view; the first set-html logs a snapshot to `ToMountain` and `__CEL_LAST_SET_HTML_INFO__`.
 * - `WebviewSetTitle` calls `WebviewInput.setWebviewTitle` when the parked entry has an input, else `webview.setTitle`; `WebviewSetIconPath` revives `{light,dark}` URIs and assigns `WebviewInput.iconPath`; `WebviewUpdateView` resolves the parked view by viewId or handle and applies `title`/`description`/`badge`; `WebviewSetOptions` applies `contentOptions` to the parked overlay webview.
 * - `WebviewPostMessage` and `WebviewMessage` parse a JSON-string message, resolve the target by viewId or handle, and post into the workbench overlay webview.
 * - `WebviewRegisterView` normalises `[handle, viewId]` and `[extensionData, viewType, options]`, registers a resolver with `__CEL_SERVICES__.WebviewViews.register(ViewID, { resolve })`, stores the resolver disposable keyed by viewId, parks the resolved `WebviewView` by viewId and handle, replays pending HTML, forwards message/viewState/dispose notifications to Cocoon, and sends `cocoon:request` `webview.resolveView` with a 10 s timeout that always resolves; `WebviewUnregisterView` disposes that resolver.
 * - `WebviewRegisterCustomEditor` registers capabilities with `CustomEditor.registerCustomEditorCapabilities` and, when a selector and priority exist, registers glob patterns with `EditorResolver.registerEditor` using `priority.option` and a `createEditorInput` that throws to defer to the built-in factory.
 * - `sky://webview/registerSerializer` registers a `WebviewPanels.registerResolver` reviver for the view type: on restore it mints a panel handle, parks `{ input, webview }` in `__CEL_WEBVIEW_VIEWS_BY_HANDLE__`, forwards message/dispose notifications to Cocoon, and sends `cocoon:request` `webview.deserialize` with `{ handle, viewType, initData, position }`; `sky://webview/unregisterSerializer` disposes the reviver.
 * - `WebviewReveal` reveals panels through `WebviewPanels.revealWebview` (or `Editor.openEditor`) and views through `show`/`Views.openView`; `WebviewDispose` disposes the parked panel input before dropping the registry entries.
 * - `MUST` resolve panel/view handles from the payload or positional `args` so Cocoon and Mountain payload shapes both work.
 *
 * ## Limits
 *
 * - When `openWebview` is unavailable or throws, the placeholder never paints and only caches `_pendingHtml`.
 * - The serializer reviver restores panels only when `__CEL_SERVICES__.WebviewPanels.registerResolver` is exposed; the panel title/options come from the revived `WebviewInput` and the ext host still needs a registered serializer for the view type.
 * - `$postMessage` ArrayBuffer arguments are not transferred; only the message payload crosses the bridge.
 * - `WebviewUnregisterCustomEditor` disposes every registered capability when the payload carries no view type.
 * - The reverse RPC `cocoon:request webview.resolveView` depends on a Cocoon-side handler; without it the resolver still resolves after its 10 s timeout and a later set-html repaints the view.
 * - Sky does not yet trigger custom-editor save/resolve reverse RPCs from the workbench custom-editor UI; only capabilities and editor-resolver registration are provided here. Cocoon maps Mountain's `ExtHostCustomEditors$onSaveCustomDocument`/`$resolveCustomEditor` legacy notifications when Mountain sends them.
 * - Most handler failures are swallowed; diagnostic output goes through `ToMountain`.
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { TauriInvoke } from "../../Polyfill/Tauri.js";

import { ToMountain } from "./Diagnostic.js";

import { Relay } from "./Relay.js";

/** Installs the webview panel, webview view and custom-editor handlers. */
export default async (Dependencies: {
	Register: (
		Channel: string,

		Handler: (Payload: any) => void,
	) => Promise<void>;

	ApplyHTMLToWebView: (view: any, html: string) => string;

	Invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
}): Promise<void> => {

	const { Register, ApplyHTMLToWebView } = Dependencies;

	// Sends one `cocoon:request` through Mountain's generic reverse bridge and
	// returns the ext-host reply.
	const CocoonRequest = async (
		Method: string,

		Payload: unknown,
	): Promise<any> => {
		try {
			const Inv = TauriInvoke();

			if (typeof Inv !== "function") return undefined;

			return await Inv("MountainIPCInvoke", {
				method: "cocoon:request",

				params: [Method, Payload],
			});
		} catch {
			return undefined;
		}
	};

	// Sends one `cocoon:notify` to the extension host, ignoring failures.
	const NotifyCocoon = (Method: string, Payload: unknown): void => {
		try {
			const Inv = TauriInvoke();

			if (typeof Inv !== "function") return;

			Inv("MountainIPCInvoke", {
				method: "cocoon:notify",

				params: [Method, Payload],
			}).catch(() => null);
		} catch {
			/* swallow */
		}
	};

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

	/** Whether the first `WebviewCreate` diagnostic has been emitted. */
	let WebViewCreateFirstLogged = false;

	await Register(SkyEvent.WebviewCreate, (Payload: any) => {
		const Handle =
			Payload?.handle != null
				? Payload.handle
				: Array.isArray(Payload?.args)

					? Payload.args[0]
					: undefined;

		if (Handle == null) return;

		const HandleRegistry: Map<string | number, any> = ((
			globalThis as any
		).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ ??= new Map());

		const ViewType = String(Payload?.viewType ?? Payload?.args?.[1] ?? "");

		const Title = String(
			Payload?.title ?? Payload?.args?.[2] ?? ViewType ?? "",
		);

		// Try to materialise a REAL workbench webview-panel via
		// `IWebviewWorkbenchService.openWebview`. When the workbench-side
		// service is wired (see CELExposeAccessor's `WebviewPanels` slot)
		// this gives us a fully-functional `WebviewInput.webview` whose
		// `setHtml(html)` actually paints; the iframe goes through the
		// stock workbench message-port plumbing the same way native
		// `vscode.window.createWebviewPanel` does. If anything in the
		// service chain is missing (decorator unresolved, init-info
		// shape mismatch, or the Layout part not ready yet) we fall back
		// to the historical no-op placeholder so the set-html listener
		// at least doesn't throw on `webview.html = X` assignment.
		// Forward panel-mode webview events back to the extension via Cocoon's
		// notification stream. Stock VS Code's MainThreadWebviewPanels owns
		// this lifecycle directly; in Land that path is replaced by the
		// Cocoon proxy in CreateWebviewPanel.ts, so we push the workbench
		// events back through `cocoon:notify` with method `webview.message`,
		// `webview.dispose` or `webview.viewState` and a payload carrying
		// the panel `handle`.
		/** Sends a `cocoon:notify` webview event to the extension host, ignoring failures. */
		const NotifyForPanel = (Method: string, NotifyPayload: any) => {
			try {
				const Inv = TauriInvoke();

				if (typeof Inv !== "function") return;

				Inv("MountainIPCInvoke", {
					method: "cocoon:notify",
					params: [Method, NotifyPayload],
				}).catch(() => null);
			} catch {
				/* swallow */
			}
		};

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

		// `$createWebviewPanel` may carry an initial icon; the workbench's
		// `openWebview(init, viewType, title, iconPath, showOptions)` takes it
		// as the fourth argument.
		const IconPath = Payload?.iconPath ?? undefined;

		let RealOverlayWebview: any = null;

		let RealWebviewInput: any = null;

		try {
			const WebviewPanels = (
				(globalThis as any).__CEL_SERVICES__ satisfies any
			)?.WebviewPanels;

			if (
				ViewType &&
				WebviewPanels &&
				typeof WebviewPanels.openWebview === "function"
			) {
				// Origin must be stable per (viewType, extensionId) for
				// session storage / cookies to stick. Use the viewType as a
				// best-effort stable seed - real extension identity isn't
				// available on the Sky side, so this approximates upstream's
				// `ExtensionKeyedWebviewOriginStore`.
				const Origin = `webview-panel-${ViewType}`;

				const WebviewInput = WebviewPanels.openWebview(
					{
						contentOptions: {
							allowForms:
								ExtensionOptions["enableForms"] !== false,
							allowScripts:
								ExtensionOptions["enableScripts"] !== false,
							// localResourceRoots default = no restrictions;
							// extensions populate this via webview.setOptions
							// once they've activated. Leaving it undefined
							// (= unrestricted in upstream) prevents the
							// "blocked extension resource" failure mode on
							// first paint.
							localResourceRoots:
								(ExtensionOptions as any).localResourceRoots ??
								undefined,
						},
						extension: undefined,
						// `disableServiceWorker: true` matches the
						// `Patch/Webview/Iframe/Service/Worker.ts` transform
						// that strips SW registration from `pre/index.html`.
						// WKWebView in Tauri refuses to register SWs on
						// `vscode-webview://` so leaving SW enabled stalls
						// the iframe handshake forever.
						options: {
							disableServiceWorker: true,
							// `enableFindWidget` defaults to false in upstream VS Code.
							// Extensions that want the find widget in their webview
							// can pass `enableFindWidget: true` in options.
							enableFindWidget: Boolean(
								ExtensionOptions["enableFindWidget"],
							),
							// Default to retaining DOM when hidden (matches upstream
							// behaviour for most panels). Extensions can override via
							// `options.retainContextWhenHidden: false`.
							retainContextWhenHidden:
								ExtensionOptions["retainContextWhenHidden"] !==
								false,
						},
						origin: Origin,
						providedViewType: ViewType,
						title: Title,
					},

					ViewType,

					Title,

					IconPath,

					{ preserveFocus: true },
				);

				RealWebviewInput = WebviewInput ?? null;

				RealOverlayWebview = WebviewInput?.webview ?? null;
			}
		} catch {
			/* swallow - fall back to placeholder */
		}

		if (
			RealOverlayWebview &&
			typeof RealOverlayWebview.setHtml === "function"
		) {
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
					NotifyForPanel("webview.message", {
						handle: Handle,
						message: Message,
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
				const EditorService = (
					(globalThis as any).__CEL_SERVICES__ satisfies any
				)?.Editor;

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
				const Pending = PendingWebViewHTMLByHandle.get(Handle);

				if (Pending) {
					RealOverlayWebview.setHtml(Pending);
				}
			} catch {
				/* swallow */
			}
		} else {
			// Fallback placeholder used when openWebview is unavailable.
			// The set-html listener writes to `_pendingHtml` via the html
			// setter; cached HTML in `__CEL_WEBVIEW_PENDING_HTML_BY_HANDLE__`
			// can be replayed onto a real overlay's `setHtml(html)` if one
			// is created later.
			HandleRegistry.set(Handle, {
				webview: {
					_isPlaceholder: true,
					_pendingHtml: "",
					set html(Value: string) {
						this._pendingHtml = Value;
					},
					get html() {
						return this._pendingHtml;
					},
				},
			});
		}

		if (!WebViewCreateFirstLogged) {
			WebViewCreateFirstLogged = true;

			ToMountain(
				"webview-bridge",

				`first-create handle=${String(Handle)} viewType=${ViewType} title=${Title} backedBy=${RealOverlayWebview ? "WebviewInput" : "placeholder"}`,
			);
		}
	});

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
	/** Whether the first `WebviewSetHTML` diagnostic has been emitted. */
	let WebViewSetHTMLFirstLogged = false;

	await Register(SkyEvent.WebviewSetHTML, (Payload: any) => {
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

		const HTMLString: string = String(
			Payload?.html ?? Payload?.value ?? "",
		);

		Relay("cel:webview:set-html", Payload);

		const Registry: Map<string, any> | undefined = (globalThis as any)
			.__CEL_WEBVIEW_VIEWS__;

		const HandleRegistry: Map<string | number, any> | undefined = (
			globalThis as any
		).__CEL_WEBVIEW_VIEWS_BY_HANDLE__;

		const ParkedView =
			(ViewID && Registry?.get(ViewID)) ||
			(Handle !== "" && HandleRegistry?.get(Handle));

		// Always cache so a late resolve can replay - even if a parked
		// view was found, the resolver may build a fresh proxy on
		// re-attach and we want the latest html available.
		if (ViewID) {
			PendingWebViewHTML.set(ViewID, HTMLString);
		}

		if (Handle !== "") {
			PendingWebViewHTMLByHandle.set(Handle, HTMLString);
		}

		const Applied = ApplyHTMLToWebView(ParkedView, HTMLString);

		// One-time confirmation log for the FIRST set-html that arrives.
		// Tells us at-a-glance whether the bridge sees the kebab-case
		// channel + canonicalised payload AND which apply-strategy hit.
		if (!WebViewSetHTMLFirstLogged) {
			WebViewSetHTMLFirstLogged = true;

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
			ToMountain(
				"webview-bridge",
				`first-set-html viewId=${ViewID} handle=${String(Handle)} htmlLen=${HTMLString.length} parkedViewFound=${!!ParkedView} applied=${Applied} hasRegistry=${!!Registry} hasHandleRegistry=${!!HandleRegistry} scriptSrc=${ScriptMatch?.[1] ?? "<none>"} snapshot=${JSON.stringify(Snapshot)}`,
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
				ts: Date.now(),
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
			ts: Date.now(),
			viewId: ViewID,
		};
	});

	// Webview-view metadata: Cocoon `view.title = X` / `view.description
	// = X` / `view.badge = X` setters fire `webview.updateView`.
	// `webview.setTitle` - extension set webview panel title via
	// `panel.title = "..."`. Forward to the parked overlay if available.
	await Register(SkyEvent.WebviewSetTitle, (Payload: any) => {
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
	});

	// `webview.setIconPath` - extension set webview panel icon.
	await Register(SkyEvent.WebviewSetIconPath, (Payload: any) => {
		Relay("cel:webview:setIconPath", Payload);

		const Handle: string | number =
			Payload?.handle ?? Payload?.viewId ?? "";

		const RawIcon =
			Payload?.iconPath ??
			Payload?.value ??
			Payload?.icon ??
			undefined;

		if (RawIcon == null) return;

		const Entry = (
			(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ as
				Map<string | number, any> | undefined
		)?.get(Handle);

		if (!Entry) return;

		try {
			const URI = (globalThis as any).__CEL_SERVICES__?.URI;

			// The ext host sends serialized URIs (`{ scheme, path, ... }`);
			// `WebviewInput.iconPath` expects revived `URI` instances (or a
			// `ThemeIcon` with an `id`).
			const Icon =
				typeof RawIcon === "object" &&
				typeof (RawIcon as any).id !== "string" &&
				URI &&
				typeof URI.revive === "function"
					? {
							dark: URI.revive((RawIcon as any).dark),
							light: URI.revive((RawIcon as any).light),
						}
					: RawIcon;

			if (Entry?.input) Entry.input.iconPath = Icon;
		} catch {
			/* non-fatal: icon stays unchanged */
		}
	});

	// `webview.updateView` notification with `{handle, viewId, title,
	// description, badge}`. Apply each non-null field to the parked
	// workbench `WebviewView`. `null` is the proxy's "explicitly unset"
	// wire form (TS undefined doesn't survive JSON), so treat null as
	// no-change.
	await Register(SkyEvent.WebviewUpdateView, (Payload: any) => {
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
	});

	// Webview options: `webview.setOptions` notification (via WebviewLifecycle)
	// and `webview.setOptions` sendRequest (via Webview.rs effect). Both now
	// emit `sky://webview/setOptions`. Applies `enableScripts`, `enableForms`,
	// `localResourceRoots` etc. to the parked overlay webview.
	await Register(SkyEvent.WebviewSetOptions, (Payload: any) => {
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
			| Map<string | number, any>
			| undefined;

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
	});

	// Webview-view post-message bridge: Cocoon `view.webview.postMessage(msg)`
	// fires `webview.postMessage` notification with `{handle, viewId,
	// message}`. This listener relays a `cel:webview:post-message` DOM
	// event regardless, then forwards into the parked workbench view's
	// webview when a viewId or handle match exists.
	await Register(SkyEvent.WebviewPostMessage, (Payload: any) => {
		const ViewID: string = String(Payload?.viewId ?? "");

		const Handle: string | number =
			Payload?.handle != null ? Payload.handle : "";

		const RawMessage = Payload?.message;

		// Stock `$postMessage(handle, jsonMessage, ...buffers)` sends the
		// message serialized as a JSON string; the iframe expects the value.
		let Message = RawMessage;

		if (typeof Message === "string") {
			try {
				Message = JSON.parse(Message);
			} catch {
				/* keep the raw string */
			}
		}

		Relay("cel:webview:post-message", {
			...Payload,
			viewId: ViewID,
			message: RawMessage,
		});

		// Resolution priority: viewId → sidebar `IWebviewViewService` view;
		// handle → editor-area panel created via `IWebviewWorkbenchService`.
		// Stock VS Code's MainThreadWebviewPanels keys panels by `handle`;
		// our Cocoon proxy in CreateWebviewPanel.ts mirrors that, so the
		// fallback by-handle lookup is what makes panel-mode postMessage
		// actually reach the iframe. Previously only viewId was checked,
		// silently dropping every panel-mode postMessage.
		const Registry: Map<string, any> | undefined = (globalThis as any)
			.__CEL_WEBVIEW_VIEWS__;

		const HandleRegistry: Map<string | number, any> | undefined = (
			globalThis as any
		).__CEL_WEBVIEW_VIEWS_BY_HANDLE__;

		const Target =
			(ViewID && Registry?.get(ViewID)) ||
			(Handle !== "" && HandleRegistry?.get(Handle));

		const Webview = Target?.webview ?? Target;

		if (typeof Webview?.postMessage !== "function") return;

		try {
			Webview.postMessage(Message);
		} catch {
			/* swallow - dead webview, message simply drops */
		}
	});

	// Legacy `webview.postMessage` notification: Mountain's
	// `SkyEmit::WebviewPostMessage` emits `sky://webview/message` with
	// `{ method, panelId, params }`; `params` is the message. Post it into the
	// parked panel so the iframe receives it through the same path as the
	// kebab-case `post-message` channel.
	await Register(SkyEvent.WebviewMessage, (Payload: any) => {
		const Handle: string | number =
			Payload?.panelId ?? Payload?.handle ?? Payload?.viewId ?? "";

		if (Handle === "") return;

		const Registry: Map<string | number, any> | undefined = (
			globalThis as any
		).__CEL_WEBVIEW_VIEWS_BY_HANDLE__;

		const Target = Registry?.get(Handle);

		const Webview = Target?.webview ?? Target;

		if (typeof Webview?.postMessage !== "function") return;

		let Message = Payload?.params;

		if (typeof Message === "string") {
			try {
				Message = JSON.parse(Message);
			} catch {
				/* keep the raw string */
			}
		}

		try {
			Webview.postMessage(Message);
		} catch {
			/* swallow - dead webview, message simply drops */
		}
	});

	// ---- Webview views (sidebar/panel webview content) ----
	// `vscode.window.registerWebviewViewProvider(viewId, provider)` from
	// an extension flows: Cocoon `WindowNamespace.ts:883` issues
	// `webview.registerView` RPC → Mountain
	// `Track/Effect/CreateEffectForRequest/Webview.rs:24` matches the
	// method, emits `sky://webview/registerView` with payload
	// `{ method, handle, args: [Handle, ViewID] }`. Without a Sky
	// listener the registration is invisible to the workbench's
	// `IWebviewViewService` registry, so when the user clicks an
	// extension's activity-bar icon the panel sits empty - the
	// resolver chain never fires. Register a workbench resolver here
	// that, when the workbench calls `resolve(webview, ct)`, posts a
	// `webview.resolveView` reverse-RPC back through Cocoon's
	// `RequestRoutingHandler.ts:294` which fans out to
	// `Provider.resolveWebviewView(view, ctx)` and the extension
	// populates `view.webview.html`.
	/** Map of registered viewId to its Cocoon handle. */
	const WebviewViewResolvers = new Map<string, number>();

	/** Disposables returned by `IWebviewViewService.register`, keyed by viewId. */
	const WebviewViewResolverDisposables = new Map<string, any>();

	// Once-per-session diagnostic so we can confirm at-a-glance from
	// `Mountain.dev.log` that this listener is actually wired into the
	// bundle, what shape Mountain hands us, and whether ViewID resolves.
	// Without this the listener was an opaque no-op when something
	// upstream (gRPC drop, payload-shape drift, missing __CEL_SERVICES__)
	// silently broke the registration chain. Subsequent emits stay quiet
	// so extension-host re-registration after a hot-reload doesn't spam
	// the IPC channel.
	/** Whether the first `WebviewRegisterView` diagnostic has been emitted. */
	let WebViewRegisterViewFirstLogged = false;

	await Register(SkyEvent.WebviewRegisterView, (Payload: any) => {
		const Args = Array.isArray(Payload?.args) ? Payload.args : [];

		const HandleArg = Args[0] ?? Payload?.handle;

		// Stock `$registerWebviewViewProvider(extensionData, viewType, options)`
		// has no handle at index 0; the object is the extension data. Cocoon's
		// `webview.registerView` carries `[handle, viewId]`. Only a scalar is a
		// handle.
		const Handle =
			HandleArg != null && typeof HandleArg !== "object"
				? HandleArg
				: undefined;

		const ViewID: string = String(
			Payload?.viewId ??
				Payload?.viewType ??
				(typeof Args[1] === "string" ? Args[1] : ""),
		);

		if (!WebViewRegisterViewFirstLogged) {
			WebViewRegisterViewFirstLogged = true;

			ToMountain(
				"webview-bridge",
				`first-registerView viewId=${ViewID} handle=${String(Handle)} hasArgs=${Array.isArray(Payload?.args)} hasViewIdKey=${typeof Payload?.viewId !== "undefined"} hasServices=${typeof (globalThis as any).__CEL_SERVICES__ === "object"} hasRegister=${typeof (globalThis as any).__CEL_SERVICES__?.WebviewViews?.register === "function"}`,
			);
		}

		if (!ViewID) return;

		// Defensive: a malformed payload (Mountain emit shape drift,
		// missing handle, etc.) shouldn't kill the rest of the
		// listener pipeline. Track + DOM-dispatch are best-effort;
		// the WebviewViewService.register call below is what actually
		// makes the panel work, so isolate failures so one doesn't
		// cascade into the other.
		try {
			WebviewViewResolvers.set(
				ViewID,
				Handle == null ? Number.NaN : Number(Handle),
			);
		} catch {
			/* Map.set on a non-string viewId is unreachable since we
			 * String()-coerced above, but keep the guard so a future
			 * payload-shape change can't poison the registry */
		}

		try {
			Relay("cel:webview:registerView", {
				handle: Handle,
				payload: Payload,
				viewId: ViewID,
			});
		} catch (DispatchError) {
			ToMountain(
				"sky-bridge",
				`webview/registerView CustomEvent dispatch failed for ${ViewID}: ${DispatchError instanceof Error ? DispatchError.message : String(DispatchError)}`,
			);
		}

		// Failure-only trace - the original log fired on every
		// webview-register event, saturating the IPC channel during
		// extension boot. The triage value lives entirely in the
		// `hasRegister=false` case: when the workbench service is
		// missing we want to know why webviews aren't attaching.
		try {
			const Services: any = (globalThis as any).__CEL_SERVICES__;

			if (!Services?.WebviewViews?.register) {
				ToMountain(
					"webview-bridge",
					`registerView viewId=${ViewID} handle=${Handle} hasRegister=false`,
				);

				return;
			}

			// Probe the workbench's `_resolvers` map straight after the
			// register call. If it doesn't contain our viewType the
			// `_resolvers` reference is on a different instance than the
			// one the WebviewViewPane uses, which is the only remaining
			// explanation for register-completes-but-resolver-never-fires.
			// A hot-reload or re-registration must replace the previous
			// resolver instead of throwing "already registered" forever.
			try {
				WebviewViewResolverDisposables.get(ViewID)?.dispose?.();
			} catch {
				/* swallow */
			}

			WebviewViewResolverDisposables.delete(ViewID);

			const Disposable = Services.WebviewViews.register(ViewID, {
				resolve: async (WebviewView: any, _Cancellation: any) => {
					// Stock `$registerWebviewViewProvider` has no handle yet:
					// the handle is minted when the workbench resolves the
					// view and is passed to `$resolveWebviewView`. Mint one
					// here so the extension host, the reverse request and the
					// handle registry all agree on the same value.
					const ViewHandle =
						Handle != null && Handle !== ""
							? Handle
							: `cel-view-${ViewID}-${Date.now().toString(36)}`;

					// Unconditional entry trace - fires the moment the
					// workbench's WebviewViewService.register / resolve
					// path invokes our resolver, BEFORE any local logic
					// can throw. Without this we cannot distinguish
					// "workbench never called us" from "workbench called
					// us but something inside this callback errored".
					try {
						ToMountain(
							"webview-bridge",

							`resolve-enter viewId=${ViewID} handle=${String(ViewHandle)} hasWebView=${!!WebviewView?.webview}`,
						);
					} catch {
						/* invoke may be unavailable mid-teardown */
					}

					// Bridge the workbench-supplied WebviewView into a
					// Cocoon-visible reference. The extension's
					// `resolveWebviewView(view, ctx)` callback runs in
					// Cocoon and sets `view.webview.html = '<html>'`,
					// `view.webview.postMessage(msg)`, etc. These calls
					// can't cross the IPC boundary directly because the
					// real `view.webview` is a workbench-internal object.
					// Park the workbench view in a window-scoped registry
					// keyed by viewId; when Cocoon's provider populates
					// `view.webview.html` the webview sends a
					// `webview.setHtml` notification that Mountain
					// forwards to `sky://webview/set-html` - a listener
					// downstream applies the html to this parked view.
					try {
						(
							((globalThis as any).__CEL_WEBVIEW_VIEWS__ ??=
								new Map()) satisfies Map<string, any>
						).set(ViewID, WebviewView);

						// Also register by handle so the set-html listener
						// can fall back to a handle lookup for payloads that
						// don't carry viewId (panel-mode webviews).
						const HandleRegistry: Map<string | number, any> = ((
							globalThis as any
						).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ ??= new Map());

						if (ViewHandle != null && ViewHandle !== "") {
							HandleRegistry.set(ViewHandle, WebviewView);
						}

						// Drain any pending HTML that arrived BEFORE this
						// resolver fired. Cocoon's `view.webview.html =
						// "<html>"` setter inside `resolveWebviewView` runs
						// synchronously after the extension's activate(),
						// which can race ahead of our resolver callback;
						// without the replay the very first iframe content
						// is dropped and the panel sits at the spinner
						// even though the chain is wired correctly.
						const PendingByViewID: Map<string, string> | undefined =
							(globalThis as any).__CEL_WEBVIEW_PENDING_HTML__;

						const PendingByHandle:
							Map<string | number, string> | undefined = (
							globalThis as any
						).__CEL_WEBVIEW_PENDING_HTML_BY_HANDLE__;

						const ApplyHTML = (globalThis as any)
							.__CEL_WEBVIEW_APPLY_HTML__ as
							((view: any, html: string) => string) | undefined;

						const PendingHTML =
							(ViewID && PendingByViewID?.get(ViewID)) ||
							(ViewHandle != null &&
								ViewHandle !== "" &&
								PendingByHandle?.get(ViewHandle)) ||
							"";

						let ReplayApplied: string | "none" = "none";

						if (PendingHTML && typeof ApplyHTML === "function") {
							ReplayApplied = ApplyHTML(WebviewView, PendingHTML);
						}

						ToMountain(
							"webview-bridge",

							`resolve viewId=${ViewID} handle=${String(ViewHandle)} hasWebView=${!!WebviewView?.webview} replayApplied=${String(ReplayApplied)} replayLen=${PendingHTML.length}`,
						);
					} catch (_e) {
						/* ignore */
					}

					// Forward workbench → extension events into Cocoon's
					// notification stream. Each subscribe returns a
					// disposable; the workbench will dispose the View
					// when the panel goes away which triggers `onDispose`
					// here, where we send the dispose notification AND
					// drop the registry entry so subsequent setHtml
					// calls don't paint into a dead view.
					const Notify = (Method: string, NotifyPayload: any) => {
						try {
							const Inv = TauriInvoke();

							if (typeof Inv !== "function") return;

							Inv("MountainIPCInvoke", {
								method: "cocoon:notify",
								params: [Method, NotifyPayload],
							}).catch(() => null);
						} catch (_e) {
							/* swallow */
						}
					};

					try {
						WebviewView.webview?.onDidReceiveMessage?.(
							(Message: unknown) => {
								Notify("webview.message", {
									handle: ViewHandle,
									message: Message,
									viewId: ViewID,
								});
							},
						);
					} catch (_e) {
						/* swallow */
					}

					try {
						WebviewView.onDidChangeVisibility?.(() => {
							Notify("webview.viewState", {
								handle: ViewHandle,
								viewId: ViewID,
								visible: !!WebviewView.visible,
							});
						});

						// Stock workbench `WebviewViewService.resolve` is
						// only invoked when the pane is being revealed -
						// `WebviewView.visible` is `true` at that moment by
						// construction. Cocoon's WebviewView shim defaults
						// `visible` to `true` so the extension's React
						// mount path (Roo, Claude, GitLens, Continue all
						// short-circuit `getHtmlContent` on a falsy
						// `view.visible`) sees the right initial value.
						// Mirror that with an explicit visible=true notify
						// so the extension-host channel agrees with both
						// ends, even on workbench builds where the
						// internal `_visible` flag flips later than the
						// resolve callback.
						Notify("webview.viewState", {
							handle: ViewHandle,
							viewId: ViewID,
							visible: true,
						});
					} catch (_e) {
						/* swallow */
					}

					try {
						WebviewView.onDispose?.(() => {
							Notify("webview.dispose", {
								handle: ViewHandle,
								viewId: ViewID,
							});

							(
								(globalThis as any)
									.__CEL_WEBVIEW_VIEWS__ satisfies
									Map<string, any> | undefined
							)?.delete(ViewID);
						});
					} catch (_e) {
						/* swallow */
					}

					// Trigger the Cocoon provider's resolveWebviewView
					// callback by dispatching a `webview.resolveView`
					// request via Mountain → Cocoon. Failure logs to
					// dev-log but doesn't surface - the workbench's
					// resolver promise must still resolve so the panel
					// pane unblocks. The round-trip is bounded by a 10 s
					// timeout that RESOLVES (never rejects): a hung
					// Cocoon request must not pin this resolver past the
					// workbench's resolve deadline and permanently fail
					// the view - the parked view repaints when the
					// extension's `sky://webview/set-html` arrives.
					try {
						const Inv = TauriInvoke();

						if (typeof Inv === "function") {
							let ResolveViewTimeout: number | undefined;

							await Promise.race([
								Inv("MountainIPCInvoke", {
									method: "cocoon:request",
									params: [
										"webview.resolveView",
										{
											handle: ViewHandle,
											title:
												typeof WebviewView?.title ===
												"string"
													? WebviewView.title
													: ViewID,
											viewId: ViewID,
										},
									],
								}).catch(() => null),

								new Promise<void>((TimeoutResolve) => {
									ResolveViewTimeout = window.setTimeout(
										() => {
											ToMountain(
												"webview-bridge",

												`resolveView timeout viewId=${ViewID} handle=${String(ViewHandle)} - resolving anyway; set-html will repaint`,
											);

											TimeoutResolve();
										},

										10_000,
									);
								}),
							]);

							if (ResolveViewTimeout !== undefined) {
								window.clearTimeout(ResolveViewTimeout);
							}
						}
					} catch (_e) {
						/* swallow */
					}
				},
			});

			if (Disposable != null) {
				WebviewViewResolverDisposables.set(ViewID, Disposable);
			}

			// Defensive: nudge the WebviewViewPane's resolution chain by
			// touching `Services.Views.openView(viewId)` if the pane is
			// already body-visible. The workbench's `WebviewViewPane.
			// activate()` is gated by `_activated` and only runs once;
			// when our register fires AFTER activation completed, the
			// `onNewResolverRegistered` listener calls `updateTreeVisibility`
			// which hits the no-op early-return. `openView` re-enters the
			// composite-show path which re-fires `onDidChangeBodyVisibility`,
			// and the workbench's `webviewViewService.resolve(...)` is
			// re-invoked - finding our just-registered resolver this
			// second pass. We only do this when the pane is already
			// visible so we don't force-open every collapsed sidebar.
			try {
				if (
					Services?.Views?.isViewVisible?.(ViewID) &&
					typeof Services?.Views?.openView === "function"
				) {
					Services.Views.openView(ViewID, false)?.catch?.(() => null);
				}
			} catch {
				/* swallow - openView is best-effort */
			}

			// One-shot post-register probe: confirm our resolver actually
			// landed in the workbench's `_resolvers` map. Bracket access
			// because `_resolvers` is a TS-private field; JS doesn't
			// enforce so this works at runtime. If `hasResolver=false` the
			// `__CEL_SERVICES__.WebviewViews` instance is divorced from
			// the one the WebviewViewPane uses (DI scope mismatch) and we
			// know the bridge is talking to the wrong service.
			if (!(globalThis as any).__CEL_REGISTER_VIEW_VERIFIED__) {
				(globalThis as any).__CEL_REGISTER_VIEW_VERIFIED__ = true;

				try {
					const Resolvers = Services.WebviewViews?._resolvers;

					const HasResolver =
						typeof Resolvers?.has === "function"
							? Resolvers.has(ViewID)

							: undefined;

					const AwaitingRevival =
						Services.WebviewViews?._awaitingRevival;

					const HasPending =
						typeof AwaitingRevival?.has === "function"
							? AwaitingRevival.has(ViewID)

							: undefined;

					ToMountain(
						"webview-bridge",

						`registerView verified viewId=${ViewID} hasResolver=${String(HasResolver)} hasPending=${String(HasPending)} disposable=${typeof Disposable} resolversSize=${Resolvers?.size} awaitingSize=${AwaitingRevival?.size}`,
					);
				} catch (ProbeError) {
					try {
						ToMountain(
							"webview-bridge",

							`registerView probe-failed viewId=${ViewID} message=${String((ProbeError as any)?.message ?? ProbeError).slice(0, 200)}`,
						);
					} catch {
						/* invoke may be unavailable mid-teardown */
					}
				}
			}
		} catch (RegisterError) {
			// `IWebviewViewService.register` throws on duplicate viewId -
			// stock VS Code's `webviewViewService.ts:108` does
			// `throw new Error("View resolver already registered for ...")`
			// when a viewId is registered twice. That happens when the
			// extension host re-registers after a hot-reload or when our
			// SkyBridge reentrancy guard didn't engage in time. Mirror
			// every failure into Mountain.dev.log via the diagnostic IPC
			// so we can triage from the file sink (console.warn lands in
			// the renderer devtools but never reaches the dev-log file).
			try {
				const Message =
					(RegisterError as any)?.message ?? String(RegisterError);

				ToMountain(
					"webview-bridge",

					`registerView ${
						String(Message).includes("already registered")
							? "dup"
							: "error"
					} viewId=${ViewID} message=${String(Message).slice(0, 200)}`,
				);
			} catch {
				/* invoke may be unavailable mid-teardown */
			}
		}
	});

	await Register(SkyEvent.WebviewUnregisterView, (Payload: any) => {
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
			WebviewViewResolvers.delete(ViewID);

			try {
				WebviewViewResolverDisposables.get(ViewID)?.dispose?.();
			} catch {
				/* swallow */
			}

			WebviewViewResolverDisposables.delete(ViewID);

			try {
				(globalThis as any).__CEL_WEBVIEW_VIEWS__?.delete?.(ViewID);
			} catch {
				/* swallow */
			}

			PendingWebViewHTML.delete(ViewID);
		}

		if (Handle != null && Handle !== "") {
			try {
				(
					globalThis as any
				).__CEL_WEBVIEW_VIEWS_BY_HANDLE__?.delete?.(Handle);
			} catch {
				/* swallow */
			}
		}

		Relay("cel:webview:unregisterView", {
			handle: Handle,
			payload: Payload,
			viewId: ViewID,
		});
	});

	// ---- Webview reveal ----
	// `webview.reveal` - extension called `panel.reveal(viewColumn, preserveFocus)`.
	// Bring the webview panel into view via the parked WebviewInput or view service.
	await Register(SkyEvent.WebviewReveal, (Payload: any) => {
		Relay("cel:webview:reveal", Payload);

		const Handle: string | number =
			Payload?.handle ?? Payload?.viewId ?? Payload?.args?.[0] ?? "";

		const ViewID: string = String(Payload?.viewId ?? "");

		const PreserveFocus: boolean = !!(Payload?.preserveFocus ?? false);

		try {
			const Services: any = (globalThis as any).__CEL_SERVICES__;

			if (ViewID && Services?.Views) {
				Services.Views.openView?.(ViewID, !PreserveFocus);
			} else {
				const Entry = (
					(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ as
						Map<string | number, any> | undefined satisfies
						Map<string | number, any> | undefined
				)?.get(Handle);

				if (Entry?.input) {
					// Panel: bring the editor tab into view through the
					// workbench's own webview service (falling back to the
					// editor service when the service is unavailable).
					if (
						typeof Services?.WebviewPanels?.revealWebview ===
						"function"
					) {
						Services.WebviewPanels.revealWebview(
							Entry.input,

							undefined,

							PreserveFocus,
						);
					} else if (
						typeof Services?.Editor?.openEditor === "function"
					) {
						void Services.Editor.openEditor(Entry.input, {
							preserveFocus: PreserveFocus,
						});
					}
				} else if (typeof Entry?.show === "function") {
					// Webview view: `$show(handle, preserveFocus)` and the
					// Cocoon reveal path share this shape.
					Entry.show(PreserveFocus);
				} else {
					const Webview = Entry?.webview ?? Entry;

					if (
						typeof Webview?.focus === "function" &&
						!PreserveFocus
					)

						Webview.focus();
				}
			}
		} catch {
			/* non-fatal */
		}
	});

	// ---- Webview dispose ----
	// Mountain emits `sky://webview/dispose` from DisposeWebviewPanel.rs,
	// WebviewDispose.rs, and the WebviewDispose gRPC notification when an
	// extension calls `panel.dispose()`. Drop the handle registry entry and
	// pending HTML so stale DOM nodes and cached HTML do not accumulate.
	await Register(SkyEvent.WebviewDispose, (Payload: any) => {
		const PanelID = Payload?.panelId ?? Payload?.handle ?? "";

		Relay("cel:webview:dispose", { panelId: PanelID });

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
				if (
					Entry?.input &&
					typeof Entry.input.dispose === "function"
				) {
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
				PendingWebViewHTMLByHandle.delete(Key);
			}

			const ViewID = String(Payload?.viewId ?? "");

			if (ViewID) {
				PendingWebViewHTML.delete(ViewID);
			}

			for (const [
				ResolverViewID,

				ResolverHandle,
			] of WebviewViewResolvers) {
				if (ResolverHandle === Number(PanelID)) {
					PendingWebViewHTML.delete(ResolverViewID);
				}
			}
		} catch {
			/* non-fatal */
		}
	});

	// ---- Custom editors ----
	// Mountain emits `sky://webview/registerCustomEditor` with payload
	// `{ method: "webview.registerCustomEditor", handle: <number>,
	//    args: [Handle, ViewType, Options] }` from
	// `Track/Effect/CreateEffectForRequest/Webview.rs:42`. We fan out
	// the CustomEvent for any Sky-side observer, register the viewType
	// capabilities with `ICustomEditorService` so the "Open With..." menu
	// surfaces it, and also register matching globs with
	// `IEditorResolverService` as a fallback. The save reverse-RPC
	// (workbench → provider) requires deeper `ICustomEditorModelManager`
	// wiring and is deferred.
	/** Registered custom-editor capability disposables keyed by viewType. */
	const CustomEditorCapabilityHandles = new Map<string, any>();

	await Register(SkyEvent.WebviewRegisterCustomEditor, (Payload: any) => {
		Relay("cel:webview:registerCustomEditor", Payload);

		try {
			const Services: any = (globalThis as any).__CEL_SERVICES__;

			if (!Services?.CustomEditor?.registerCustomEditorCapabilities)

				return;

			// Resolve viewType from either payload format defensively.
			// New (named-key): { viewType, options, selector, handle }
			// Old (positional): { args: [handle, viewType, options, ...] }
			// The old code read ONLY Args[1], which was always "" after Cocoon
			// switched to named-key payloads, silently skipping registration.
			const Args: unknown[] = Array.isArray(Payload?.args)

				? Payload.args
				: [];

			const ViewType: string = String(
				Payload?.viewType ??
					(typeof Args[1] === "string" && Args[1].length > 0
						? Args[1]
						: undefined) ??
					"",
			);

			// Options: prefer named-key payload.options, fall back to Args[2].
			const Options: Record<string, unknown> =
				Payload?.options !== null &&
				typeof Payload?.options === "object"
					? (Payload.options as Record<string, unknown>)

					: Args[2] !== null && typeof Args[2] === "object"
						? (Args[2] as Record<string, unknown>)

						: {};

			// Selector: glob patterns like [{ filenamePattern: "*.{png,...}" }]
			const Selector: unknown[] = Array.isArray(Payload?.selector)

				? Payload.selector
				: [];

			if (!ViewType || CustomEditorCapabilityHandles.has(ViewType))

				return;

			// Register capabilities (metadata used by VS Code's
			// CustomEditorContribution for multi-editor and lifecycle).
			const Disposable =
				Services.CustomEditor.registerCustomEditorCapabilities(
					ViewType,

					{
						supportsMultipleEditorsPerDocument: Boolean(
							Options["supportsMultipleEditorsPerDocument"],
						),
					},
				);

			if (Disposable != null) {
				CustomEditorCapabilityHandles.set(ViewType, Disposable);
			}

			// Also register with IEditorResolverService so VS Code routes
			// matching file opens to this custom editor. This is a fallback
			// for when CustomEditorContribution's manifest-based registration
			// hasn't fired yet (e.g. extension activates lazily on first open).
			// Priority is `option` so VS Code's builtin factory (from the
			// manifest contribution) takes precedence when both are registered.
			const EditorResolver = Services?.EditorResolver;

			const Priority = Services?.RegisteredEditorPriority;

			if (
				typeof EditorResolver?.registerEditor === "function" &&
				Selector.length > 0 &&
				Priority
			) {
				for (const S of Selector) {
					const GlobPattern =
						typeof S === "string"
							? S
							: typeof (S as any)?.filenamePattern === "string"
								? (S as any).filenamePattern
								: null;

					if (!GlobPattern) continue;

					try {
						EditorResolver.registerEditor(
							GlobPattern,

							{
								id: ViewType,
								label: String(
									(Options as any)["displayName"] ?? ViewType,
								),
								priority: Priority.option,
							},

							{},

							{
								// createEditorInput MUST NOT return undefined/null -
								// VS Code would crash trying to read .editor on the
								// result. We throw so the resolver falls through to
								// CustomEditorContribution's builtin factory, which
								// is tried first (higher priority) and is the
								// canonical path for custom editors. Our registration
								// here serves primarily to trigger the
								// onCustomEditor:* activation event so the extension
								// activates and registers its provider.
								createEditorInput: () => {
									throw new Error(
										`[Sky:CEL] defer-to-builtin:${ViewType}`,
									);
								},
							},
						);
					} catch {
						// Non-fatal: manifest-based registration still works.
					}
				}
			}
		} catch (Error) {
			try {
				const W = globalThis as any;

				if (W?.process?.env?.Trace?.includes?.("cel-customeditor")) {
					(W.console || console).warn(
						`[Sky:CEL-CustomEditor] registerCapability failed: ${
							(Error as { message?: string })?.message ??
							String(Error)
						}`,
					);
				}
			} catch {}
		}
	});

	await Register(SkyEvent.WebviewUnregisterCustomEditor, (Payload: any) => {
		Relay("cel:webview:unregisterCustomEditor", Payload);

		try {
			const Args: unknown[] = Array.isArray(Payload?.args)

				? Payload.args
				: [];

			// `$unregisterEditorProvider(viewType)` carries the view type;
			// Cocoon's `webview.unregisterCustomEditor` may carry only a
			// handle. Dispose the matching capability when the view type is
			// known and fall back to dispose-all on shutdown.
			const ViewType: string = String(
				Payload?.viewType ??
					(typeof Args[0] === "string" && Args[0].length > 0
						? Args[0]
						: undefined) ??
					"",
			);

			if (ViewType) {
				const Disposable = CustomEditorCapabilityHandles.get(ViewType);

				try {
					Disposable?.dispose?.();
				} catch {}

				CustomEditorCapabilityHandles.delete(ViewType);

				return;
			}

			for (const [, Disposable] of CustomEditorCapabilityHandles) {
				try {
					Disposable?.dispose?.();
				} catch {}
			}

			CustomEditorCapabilityHandles.clear();
		} catch {}
	});

	// ---- Webview panel serializers ----
	// `$registerSerializer`/`$unregisterSerializer` are MainThreadWebviewPanels
	// calls from the ext host. Mountain forwards them as the kebab-case channels
	// below; registering a workbench resolver makes the restored WebviewInput
	// call back into the ext host with `webview.deserialize`.
	/** Disposables returned by `WebviewPanels.registerResolver`, keyed by view type. */
	const SerializerResolvers = new Map<string, any>();

	/** Monotonic suffix for restored panel handles. */
	let RestoredPanelCounter = 0;

	await Register("sky://webview/registerSerializer", (Payload: any) => {
		Relay("cel:webview:registerSerializer", Payload);

		const ViewType = String(Payload?.viewType ?? "");

		if (!ViewType) return;

		try {
			SerializerResolvers.get(ViewType)?.dispose?.();
		} catch {
			/* swallow */
		}

		SerializerResolvers.delete(ViewType);

		try {
			const Services: any = (globalThis as any).__CEL_SERVICES__;

			const WebviewPanels = Services?.WebviewPanels;

			if (
				!WebviewPanels ||
				typeof WebviewPanels.registerResolver !== "function"
			) {
				ToMountain(
					"webview-bridge",

					`registerSerializer viewType=${ViewType} hasRegisterResolver=false`,
				);

				return;
			}

			const Disposable = WebviewPanels.registerResolver({
				canResolve: (WebviewInput: any) => {
					const InputViewType = WebviewInput?.viewType;

					return (
						InputViewType === ViewType ||
						InputViewType === `mainThreadWebview-${ViewType}`
					);
				},

				resolveWebview: async (WebviewInput: any) => {
					const Webview = WebviewInput?.webview;

					const RawViewType = String(WebviewInput?.viewType ?? "");

					const ExternalViewType = RawViewType.startsWith(
						"mainThreadWebview-",
					)
						? RawViewType.slice("mainThreadWebview-".length)
						: RawViewType || ViewType;

					RestoredPanelCounter += 1;

					const Handle = `cel-panel-${ExternalViewType}-${Date.now().toString(36)}-${RestoredPanelCounter}`;

					const HandleRegistry: Map<string | number, any> = ((
						globalThis as any
					).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ ??= new Map());

					HandleRegistry.set(Handle, {
						input: WebviewInput,
						webview: Webview,
					});

					try {
						Webview?.onMessage?.((Message: unknown) => {
							NotifyCocoon("webview.message", {
								handle: Handle,
								message: Message,
							});
						});
					} catch {
						/* swallow */
					}

					try {
						WebviewInput?.onWillDispose?.(() => {
							NotifyCocoon("webview.dispose", {
								handle: Handle,
							});

							HandleRegistry.delete(Handle);
						});
					} catch {
						/* swallow */
					}

					try {
						const EditorService = Services?.Editor;

						if (
							EditorService &&
							typeof EditorService.onDidActiveEditorChange ===
								"function"
						) {
							const Subscription =
								EditorService.onDidActiveEditorChange(
									() => {
										const IsActive =
											EditorService.activeEditor ===
											WebviewInput;

										NotifyCocoon("webview.viewState", {
											active: IsActive,

											handle: Handle,

											viewColumn: 1,

											visible: IsActive,
										});
									},
								);

							WebviewInput?.onWillDispose?.(() => {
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

					let State: any;

					if (Webview?.state) {
						try {
							State = JSON.parse(Webview.state);
						} catch {
							State = undefined;
						}
					}

					const Group = WebviewInput?.group;

					let Position = 0;

					if (
						typeof Group === "number" &&
						typeof Services?.EditorGroups?.getGroups === "function"
					) {
						try {
							const Groups = Services.EditorGroups.getGroups(2);

							if (Array.isArray(Groups)) {
								const Index = Groups.findIndex(
									(Candidate: any) =>
										Candidate?.id === Group,
								);

								if (Index >= 0) Position = Index;
							}
						} catch {
							/* swallow */
						}
					}

					const Active =
						Services?.Editor?.activeEditor === WebviewInput;

					const DeserializeResult = await CocoonRequest(
						"webview.deserialize",

						{
							handle: Handle,

							initData: {
								active: Active,

								panelOptions: Webview?.options ?? {},

								state: State,

								title:
									typeof WebviewInput?.getTitle ===
									"function"
										? WebviewInput.getTitle()
										: String(
												WebviewInput?.getName?.() ??
													"",
											),

								webviewOptions:
									Webview?.contentOptions ?? {},
							},

							position: Position,

							viewType: ExternalViewType,
						},
					);

					if (DeserializeResult === undefined) {
						ToMountain(
							"webview-bridge",

							`deserialize failed viewType=${ExternalViewType} handle=${Handle}`,
						);

						HandleRegistry.delete(Handle);
					} else {
						NotifyCocoon("webview.viewState", {
							active: Active,

							handle: Handle,

							viewColumn: 1,

							visible: Active,
						});
					}
				},
			});

			if (Disposable != null) {
				SerializerResolvers.set(ViewType, Disposable);
			}
		} catch (Error) {
			try {
				ToMountain(
					"webview-bridge",

					`registerSerializer failed viewType=${ViewType} message=${
						(Error as { message?: string })?.message ??
						String(Error)
					}`,
				);
			} catch {}
		}
	});

	await Register("sky://webview/unregisterSerializer", (Payload: any) => {
		Relay("cel:webview:unregisterSerializer", Payload);

		const ViewType = String(Payload?.viewType ?? "");

		if (!ViewType) return;

		try {
			SerializerResolvers.get(ViewType)?.dispose?.();
		} catch {
			/* swallow */
		}

		SerializerResolvers.delete(ViewType);
	});
};
