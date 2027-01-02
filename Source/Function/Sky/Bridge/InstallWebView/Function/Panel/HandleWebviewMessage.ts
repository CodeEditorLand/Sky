/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Panel/HandleWebviewMessage.ts: handles `sky://webview/message`: relays the legacy DOM mirror and posts the decoded message into the parked webview.
 *
 * @module Bridge/InstallWebView/Function/Panel/HandleWebviewMessage
 */

import { Relay } from "../../../Relay.js";

import DecodeWebviewPostedMessage from "../Codec/DecodeWebviewPostedMessage.js";

import UnwrapWebviewMessagePayload from "../Codec/UnwrapWebviewMessagePayload.js";

import WebviewBuffersField from "../Codec/WebviewBuffersField.js";

export default (Payload: any): void => {
	const Handle: string | number =
		Payload?.panelID || Payload?.handle || Payload?.viewId || "";

	// DOM mirror for the legacy `{ method, panelID, params }` shape. This
	// used to be a second `Register` in `InstallTasksAndDecorations.ts`
	// that the first-owner-wins dedupe skipped; keeping the mirror beside
	// the iframe post preserves `cel:webview:message` without a second
	// listener.
	Relay("cel:webview:message", {
		method: Payload?.method,
		panelID: Payload?.panelID,
		params: Payload?.params,
	});

	if (Handle === "") return;

	const Target = (
		(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ satisfies
			Map<string | number, any> | undefined
	)?.get(Handle);

	const Webview = Target?.webview ?? Target;

	if (typeof Webview?.postMessage !== "function") return;

	const Unwrapped = UnwrapWebviewMessagePayload(
		Payload?.params ?? Payload?.message,

		WebviewBuffersField(Payload),
	);

	const { arrayBuffers, message: Message } = DecodeWebviewPostedMessage(
		Unwrapped.message,

		Unwrapped.buffers,
	);

	try {
		if (arrayBuffers.length > 0) {
			Webview.postMessage(Message, arrayBuffers);
		} else {
			Webview.postMessage(Message);
		}
	} catch {
		/* swallow - dead webview, message simply drops */
	}
};
