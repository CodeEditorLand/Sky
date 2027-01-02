/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/View/HandleWebviewRegisterView.ts: handles `sky://webview/registerView`: registers the workbench view resolver and forwards view events to Cocoon.
 *
 * @module Bridge/InstallWebView/Function/View/HandleWebviewRegisterView
 */

import { SkyWebViewAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/WebView.js";

import RecordDiagnostic, { DiagnosticEvent } from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { GlobalProviderRegistrationBroker } from "@codeeditorland/common/Generated/ProviderRegistration/ProviderRegistration.js";

import { MintRequestID } from "@codeeditorland/common/Target/Function/Identity.js";

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import { HostInvoke } from "../../../../../Polyfill/Host.js";

import { ScheduleTimeout, SystemClock, type Timer } from "@codeeditorland/common/Target/Function/Clock.js";

import { Relay } from "../../../Relay.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import type WebViewRuntime from "../../Type/WebViewRuntime.js";

import EncodeWebviewReceivedMessage from "../Codec/EncodeWebviewReceivedMessage.js";

import NotifyForPanel from "../Bridge/NotifyForPanel.js";

export default (Runtime: WebViewRuntime, Payload: any): void => {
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

	if (!ViewID) return;

	// The DOM mirror stays live in every mode so Sky-side observers see
	// every registration; stock `MainThreadWebviewViews` owns the provider
	// registration under native extension-host RPC, so the fallback resolver,
	// broker claim, openView nudge and probes below stay non-native only.
	try {
		Relay("cel:webview:registerView", {
			handle: Handle,
			payload: Payload,
			viewId: ViewID,
		});
	} catch (DispatchError) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`webview/registerView CustomEvent dispatch failed for ${ViewID}: ${DispatchError instanceof Error ? DispatchError.message : String(DispatchError)}`,

			{
				Source: "InstallWebView.ts:1428",
				Tag: "sky-bridge",
			},
		);
	}

	if (SkyWebViewAdapter.NativeExtensionHostOwns()) return;

	// Once-per-session diagnostic so we can confirm at-a-glance from
	// `Mountain.dev.log` that this listener is actually wired into the
	// bundle, what shape Mountain hands us, and whether ViewID resolves.
	// Without this the listener was an opaque no-op when something
	// upstream (gRPC drop, payload-shape drift, missing __CEL_SERVICES__)
	// silently broke the registration chain. Subsequent emits stay quiet
	// so extension-host re-registration after a hot-reload doesn't spam
	// the IPC channel.
	if (!Runtime.WebViewRegisterViewFirstLogged) {
		Runtime.WebViewRegisterViewFirstLogged = true;

		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`first-registerView viewId=${ViewID} handle=${String(Handle)} hasArgs=${Array.isArray(Payload?.args)} hasViewIDKey=${typeof Payload?.viewId !== "undefined"} hasServices=${typeof ReadCelService() === "object"} hasRegister=${typeof ReadCelService<any>(CelServiceKey.WebviewViews)?.register === "function"}`,

			{
				Source: "InstallWebView.ts:1394",
				Tag: "webview-bridge",
			},
		);
	}

	// Defensive: a malformed payload (Mountain emit shape drift,
	// missing handle, etc.) shouldn't kill the rest of the
	// listener pipeline. Track + DOM-dispatch are best-effort;
	// the WebviewViewService.register call below is what actually
	// makes the panel work, so isolate failures so one doesn't
	// cascade into the other.
	try {
		Runtime.WebviewViewResolvers.set(
			ViewID,

			Handle == null ? Number.NaN : Number(Handle),
		);
	} catch {
		/* Map.set on a non-string viewId is unreachable since we
		 * String()-coerced above, but keep the guard so a future
		 * payload-shape change can't poison the registry */
	}

	// Failure-only trace - the original log fired on every
	// webview-register event, saturating the IPC channel during
	// extension boot. The triage value lives entirely in the
	// `hasRegister=false` case: when the workbench service is
	// missing we want to know why webviews aren't attaching.
	try {
		const Services: any = ReadCelService();

		if (!ReadCelService<any>(CelServiceKey.WebviewViews, Services)?.register) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`registerView viewId=${ViewID} handle=${Handle} hasRegister=false`,

				{
					Source: "InstallWebView.ts:1444",
					Tag: "webview-bridge",
				},
			);

			return;
		}

		const Accepted = GlobalProviderRegistrationBroker.ReplaceWebview(
			ViewID,

			"Sky/Bridge",
		);

		if (!Accepted.Ok) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`registerView refused viewId=${ViewID} code=${Accepted.Refusal.Code} message=${Accepted.Refusal.Message}`,

				{
					Source: "InstallWebView.ts:1459",
					Tag: "webview-bridge",
				},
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
			Runtime.WebviewViewResolverDisposables.get(ViewID)?.dispose?.();
		} catch {
			/* swallow */
		}

		Runtime.WebviewViewResolverDisposables.delete(ViewID);

		const Disposable = SkyWebViewAdapter.NativeExtensionHostOwns()
			? undefined
			: Services.WebviewViews.register(ViewID, {
					resolve: async (
						WebviewView: any,

						_Cancellation: any,
					) => {
						// Stock `$registerWebviewViewProvider` has no handle yet:
						// the handle is minted when the workbench resolves the
						// view and is passed to `$resolveWebviewView`. Mint one
						// here so the extension host, the reverse request and the
						// handle registry all agree on the same value.
						const ViewHandle =
							Handle != null && Handle !== ""
								? Handle
								: `cel-view-${ViewID}-${MintRequestID()}`;

						// Unconditional entry trace - fires the moment the
						// workbench's WebviewViewService.register / resolve
						// path invokes our resolver, BEFORE any local logic
						// can throw. Without this we cannot distinguish
						// "workbench never called us" from "workbench called
						// us but something inside this callback errored".
						try {
							RecordDiagnostic(
								DiagnosticEvent.BridgeServiceCallFailed,

								`resolve-enter viewId=${ViewID} handle=${String(ViewHandle)} hasWebView=${!!WebviewView?.webview}`,

								{
									Source: "InstallWebView.ts:1508",
									Tag: "webview-bridge",
								},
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
								((
									globalThis as any
								).__CEL_WEBVIEW_VIEWS__ ??=
									new Map()) satisfies Map<string, any>
							).set(ViewID, WebviewView);

							// Also register by handle so the set-html listener
							// can fall back to a handle lookup for payloads that
							// don't carry viewId (panel-mode webviews).
							const HandleRegistry: Map<
								string | number,
								any
							> = ((
								globalThis as any
							).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ ??=
								new Map());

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
							const PendingByViewID:
								Map<string, string> | undefined = (
								globalThis as any
							).__CEL_WEBVIEW_PENDING_HTML__;

							const PendingByHandle:
								Map<string | number, string> | undefined = (
								globalThis as any
							).__CEL_WEBVIEW_PENDING_HTML_BY_HANDLE__;

							const ApplyHTML = (globalThis as any)
								.__CEL_WEBVIEW_APPLY_HTML__ as
								| ((view: any, html: string) => string)
								| undefined;

							const PendingHTML =
								(ViewID && PendingByViewID?.get(ViewID)) ||
								(ViewHandle != null &&
									ViewHandle !== "" &&
									PendingByHandle?.get(ViewHandle)) ||
								"";

							let ReplayApplied: string | "none" = "none";

							if (
								PendingHTML &&
								typeof ApplyHTML === "function"
							) {
								ReplayApplied = ApplyHTML(
									WebviewView,

									PendingHTML,
								);
							}

							RecordDiagnostic(
								DiagnosticEvent.BridgeServiceCallFailed,

								`resolve viewId=${ViewID} handle=${String(ViewHandle)} hasWebView=${!!WebviewView?.webview} replayApplied=${String(ReplayApplied)} replayLen=${PendingHTML.length}`,

								{
									Source: "InstallWebView.ts:1596",
									Tag: "webview-bridge",
								},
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

						try {
							const Webview = WebviewView.webview;

							(typeof Webview?.onMessage === "function"
								? Webview.onMessage.bind(Webview)
								: typeof Webview?.onDidReceiveMessage ===
									  "function"
									? Webview.onDidReceiveMessage.bind(
											Webview,
										)
									: undefined)?.((Message: unknown) => {
								const Encoded =
									EncodeWebviewReceivedMessage(Message);

								NotifyForPanel("webview.message", {
									buffers: Encoded.buffers,
									handle: ViewHandle,
									message: Encoded.message,
									viewId: ViewID,
								});
							});
						} catch (_e) {
							/* swallow */
						}

						try {
							WebviewView.onDidChangeVisibility?.(() => {
								NotifyForPanel("webview.viewState", {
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
							NotifyForPanel("webview.viewState", {
								handle: ViewHandle,
								viewId: ViewID,
								visible: true,
							});
						} catch (_e) {
							/* swallow */
						}

						try {
							WebviewView.onDispose?.(() => {
								NotifyForPanel("webview.dispose", {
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
							const Inv = HostInvoke();

							if (typeof Inv === "function") {
								let ResolveViewTimeout: Timer | undefined;

								await Promise.race([
									Inv("MountainIPCInvoke", {
										method: Channel.CocoonRequest,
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
										ResolveViewTimeout =
											ScheduleTimeout(
												SystemClock,

												() => {
													RecordDiagnostic(
														DiagnosticEvent.BridgeServiceCallFailed,

														`resolveView timeout viewId=${ViewID} handle=${String(ViewHandle)} - resolving anyway; set-html will repaint`,

														{
															Source: "InstallWebView.ts:1742",
															Tag: "webview-bridge",
														},
													);

													TimeoutResolve();
												},

												10_000,
											);
									}),
								]);

								ResolveViewTimeout?.Cancel();
							}
						} catch (_e) {
							/* swallow */
						}
					},
				});

		if (Disposable != null) {
			Runtime.WebviewViewResolverDisposables.set(ViewID, Disposable);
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
				ReadCelService<any>(CelServiceKey.Views, Services)?.isViewVisible?.(ViewID) &&
				typeof ReadCelService<any>(CelServiceKey.Views, Services)?.openView === "function"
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

				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					`registerView verified viewId=${ViewID} hasResolver=${String(HasResolver)} hasPending=${String(HasPending)} disposable=${typeof Disposable} resolversSize=${Resolvers?.size} awaitingSize=${AwaitingRevival?.size}`,

					{
						Source: "InstallWebView.ts:1819",
						Tag: "webview-bridge",
					},
				);
			} catch (ProbeError) {
				try {
					RecordDiagnostic(
						DiagnosticEvent.BridgeServiceCallFailed,

						`registerView probe-failed viewId=${ViewID} message=${String((ProbeError as any)?.message ?? ProbeError).slice(0, 200)}`,

						{
							Source: "InstallWebView.ts:1826",
							Tag: "webview-bridge",
						},
					);
				} catch {
					/* invoke may be unavailable mid-teardown */
				}
			}
		}
	} catch (RegisterError) {
		// The typed registration broker owns duplicate refusal; a throw
		// from the workbench service is a service failure, so release the
		// accepted key and report the error for triage.
		GlobalProviderRegistrationBroker.ReleaseWebview(ViewID);

		try {
			const Message =
				(RegisterError as any)?.message ?? String(RegisterError);

			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`registerView error viewId=${ViewID} message=${String(Message).slice(0, 200)}`,

				{
					Source: "InstallWebView.ts:1846",
					Tag: "webview-bridge",
				},
			);
		} catch {
			/* invoke may be unavailable mid-teardown */
		}
	}
};
