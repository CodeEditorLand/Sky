/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Panel/HandleWebviewPostMessage.ts: handles `sky://webview/post-message`: decodes buffers, relays the DOM mirror and posts into the parked webview.
 *
 * @module Bridge/InstallWebView/Function/Panel/HandleWebviewPostMessage
 */

import { Relay } from "../../../Relay.js";

import DecodeWebviewPostedMessage from "../Codec/DecodeWebviewPostedMessage.js";

import UnwrapWebviewMessagePayload from "../Codec/UnwrapWebviewMessagePayload.js";

import WebviewBuffersField from "../Codec/WebviewBuffersField.js";

export default (Payload: any): void => {
	const ViewID: string = String(Payload?.viewId ?? "");

	const Handle: string | number =
		Payload?.handle != null ? Payload.handle : "";

	// Stock `$postMessage(handle, jsonMessage, ...buffers)` sends the
	// message serialized as a JSON string plus base64 `buffers`; legacy
	// senders may pass the `{ message, transfer }` wrapper. Decode both
	// into the value and ArrayBuffers the iframe expects.
	const Unwrapped = UnwrapWebviewMessagePayload(
		Payload?.message,

		WebviewBuffersField(Payload),
	);

	const RawMessage = Unwrapped.message;

	const { arrayBuffers, message: Message } = DecodeWebviewPostedMessage(
		RawMessage,

		Unwrapped.buffers,
	);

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
		if (arrayBuffers.length > 0) {
			Webview.postMessage(Message, arrayBuffers);
		} else {
			Webview.postMessage(Message);
		}
	} catch {
		/* swallow - dead webview, message simply drops */
	}
};
