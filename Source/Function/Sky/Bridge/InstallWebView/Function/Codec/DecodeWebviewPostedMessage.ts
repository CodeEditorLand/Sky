/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Codec/DecodeWebviewPostedMessage.ts: revives an ext-host `postMessage` payload into real ArrayBuffers and typed-array views.
 *
 * @module Bridge/InstallWebView/Function/Codec/DecodeWebviewPostedMessage
 */

import ArrayBufferReviver from "./ArrayBufferReviver.js";

import WebviewArrayBuffers from "./WebviewArrayBuffers.js";

import WebviewBufferList from "./WebviewBufferList.js";

/**
 * Revives an ext-host `postMessage` payload (`message` + base64 `buffers`):
 * decodes the buffers and replaces the array-buffer placeholders in the
 * JSON-string message (or an already-parsed object) with real ArrayBuffers
 * and typed-array views.
 */
export default (
	RawMessage: unknown,

	RawBuffers: unknown,
): { message: any; arrayBuffers: ArrayBuffer[] } => {
	const ArrayBuffers = WebviewArrayBuffers(WebviewBufferList(RawBuffers));

	let Message: any = RawMessage;

	if (typeof Message === "string") {
		try {
			Message = JSON.parse(Message, ArrayBufferReviver(ArrayBuffers));
		} catch {
			/* keep the raw string */
		}
	} else if (
		ArrayBuffers.length > 0 &&
		Message &&
		typeof Message === "object"
	) {
		try {
			Message = JSON.parse(
				JSON.stringify(Message),

				ArrayBufferReviver(ArrayBuffers),
			);
		} catch {
			/* keep the parsed object */
		}
	}

	return { arrayBuffers: ArrayBuffers, message: Message };
};
