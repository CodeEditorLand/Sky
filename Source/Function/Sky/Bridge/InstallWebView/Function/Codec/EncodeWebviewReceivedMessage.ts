/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Codec/EncodeWebviewReceivedMessage.ts: builds the `webview.message` notification payload for one workbench message.
 *
 * @module Bridge/InstallWebView/Function/Codec/EncodeWebviewReceivedMessage
 */

import SerializeWebviewMessageForExt from "./SerializeWebviewMessageForExt.js";
import SplitWebviewEvent from "./SplitWebviewEvent.js";

/**
 * Builds the `webview.message` notification payload for one workbench message:
 * the serialized message stays wrapped in Sky's `{ message, transfer }` event
 * shape (so Cocoon unwraps exactly one level, as it did before binary support)
 * and the base64 buffers are also exposed as the top-level `buffers` field.
 */
export default (
	Raw: unknown,
): {
	message: { message: unknown; transfer: string[] };

	buffers: string[];
} => {
	const { message } = SplitWebviewEvent(Raw);

	const Serialized = SerializeWebviewMessageForExt(message);

	return {
		buffers: Serialized.buffers,

		message: {
			message: Serialized.message,

			transfer: Serialized.buffers,
		},
	};
};
