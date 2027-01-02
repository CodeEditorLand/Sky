/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Lifecycle/HandleWebviewReveal.ts: handles `sky://webview/reveal`: brings the parked panel or view into view in the requested group.
 *
 * @module Bridge/InstallWebView/Function/Lifecycle/HandleWebviewReveal
 */

import { Relay } from "../../../Relay.js";
import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";
import type WebViewRuntime from "../../Type/WebViewRuntime.js";
import ResolveShowGroup from "../Panel/ResolveShowGroup.js";
import RetryPendingWebViewCreate from "../Panel/RetryPendingWebViewCreate.js";

export default (Runtime: WebViewRuntime, Payload: any): void => {
	Relay("cel:webview:reveal", Payload);

	const Handle: string | number =
		Payload?.handle ?? Payload?.viewId ?? Payload?.args?.[0] ?? "";

	const ViewID: string = String(Payload?.viewId ?? "");

	const PreserveFocus: boolean = !!(Payload?.preserveFocus ?? false);

	const ShowGroup = ResolveShowGroup(Payload?.viewColumn);

	if (Handle !== "") RetryPendingWebViewCreate(Runtime, Handle);

	try {
		const Services: any = ReadCelService();

		if (ViewID && ReadCelService<any>(CelServiceKey.Views, Services)) {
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
					typeof ReadCelService<any>(
						CelServiceKey.WebviewPanels,
						Services,
					)?.revealWebview === "function"
				) {
					Services.WebviewPanels.revealWebview(
						Entry.input,

						ShowGroup,

						PreserveFocus,
					);
				} else if (
					typeof ReadCelService<any>(CelServiceKey.Editor, Services)
						?.openEditor === "function"
				) {
					void Services.Editor.openEditor(
						Entry.input,

						{
							preserveFocus: PreserveFocus,
						},

						ShowGroup,
					);
				}
			} else if (typeof Entry?.show === "function") {
				// Webview view: `$show(handle, preserveFocus)` and the
				// Cocoon reveal path share this shape.
				Entry.show(PreserveFocus);
			} else {
				const Webview = Entry?.webview ?? Entry;

				if (typeof Webview?.focus === "function" && !PreserveFocus)
					Webview.focus();
			}
		}
	} catch {
		/* non-fatal */
	}
};
