/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Codec/SerializeWebviewMessageForExt.ts: serializes one workbench webview message for the ext host.
 *
 * @module Bridge/InstallWebView/Function/Codec/SerializeWebviewMessageForExt
 */

import EncodeBytesBase64 from "@codeeditorland/common/Target/Function/EncodeBytesBase64.js";

import WebviewArrayBufferViewTypes from "../../Value/WebviewArrayBufferViewTypes.js";

// ---- Webview binary message codec ----
//
// The vanilla ext host serializes ArrayBuffer/typed-array payloads as
// `$$vscode_array_buffer_reference$$` placeholders plus a trailing list of
// buffers (`ExtHostWebview.postMessage`). Across Land's JSON/Tauri hops those
// buffers travel as base64 strings: Mountain forwards the ext-host `buffers`
// array on `sky://webview/post-message`, and Sky revives the references into
// real ArrayBuffers before handing the message to the workbench webview. In
// the other direction the workbench `onMessage` event delivers
// `{ message, transfer }`; Sky serializes the message the same way (placeholder
// objects) and base64-encodes the extracted buffers into `buffers` so
// Cocoon's `ExtHostWebviews.$onMessage(handle, jsonMessage, buffers)` receives
// real `VSBuffer` entries.

/**
 * Serializes one workbench webview message for the ext host, extracting
 * ArrayBuffer/typed-array payloads into base64 `buffers` and replacing them
 * with `$$vscode_array_buffer_reference$$` placeholders.
 */
export default (
	Message: unknown,
): {
	message: unknown;

	buffers: string[];
} => {
	const ArrayBuffers: ArrayBuffer[] = [];

	const AddBuffer = (Buffer: ArrayBuffer): number => {
		let Index = ArrayBuffers.indexOf(Buffer);

		if (Index < 0) {
			Index = ArrayBuffers.length;

			ArrayBuffers.push(Buffer);
		}

		return Index;
	};

	try {
		const JSONText = JSON.stringify(
			Message,

			(_Key: string, Value: unknown): unknown => {
				if (
					typeof ArrayBuffer !== "undefined" &&
					Value instanceof ArrayBuffer
				) {
					return {
						$$vscode_array_buffer_reference$$: true,

						index: AddBuffer(Value),
					};
				}

				if (ArrayBuffer.isView(Value)) {
					const Type =
						WebviewArrayBufferViewTypes[
							(Value as any).constructor.name
						];

					if (Type !== undefined) {
						return {
							$$vscode_array_buffer_reference$$: true,

							index: AddBuffer(Value.buffer as ArrayBuffer),

							view: {
								byteLength: Value.byteLength,

								byteOffset: Value.byteOffset,

								type: Type,
							},
						};
					}
				}

				return Value;
			},
		);

		const Serialized = JSONText === undefined ? null : JSON.parse(JSONText);

		const Buffers: string[] = [];

		for (const Buffer of ArrayBuffers) {
			Buffers.push(EncodeBytesBase64(new Uint8Array(Buffer)));
		}

		return { buffers: Buffers, message: Serialized };
	} catch {
		try {
			const JSONText = JSON.stringify(Message);

			return {
				buffers: [],

				message: JSONText === undefined ? null : JSON.parse(JSONText),
			};
		} catch {
			return { buffers: [], message: null };
		}
	}
};
