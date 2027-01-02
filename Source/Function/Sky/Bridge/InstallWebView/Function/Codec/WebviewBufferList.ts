/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Codec/WebviewBufferList.ts: normalizes a `buffers`/`transfer`/`arrayBuffers` value to byte arrays.
 *
 * @module Bridge/InstallWebView/Function/Codec/WebviewBufferList
 */

import BufferBytes from "@codeeditorland/common/Target/Function/BufferBytes.js";

/** Normalizes a `buffers`/`transfer`/`arrayBuffers` value to byte arrays. */
const WebviewBufferList = (Value: unknown): Uint8Array[] => {
	if (Value === null || Value === undefined) return [];

	if (Array.isArray(Value)) {
		if (
			Value.length > 0 &&
			Value.every((Each) => typeof Each === "number")
		) {
			return [Uint8Array.from(Value as number[])];
		}

		const Out: Uint8Array[] = [];

		for (const Each of Value) {
			const Bytes = BufferBytes(Each);

			if (Bytes) Out.push(Bytes);
		}

		return Out;
	}

	if (typeof Value === "object") {
		const Record = Value as Record<string, unknown>;

		if (Record["buffers"] !== undefined) {
			return WebviewBufferList(Record["buffers"]);
		}

		if (Record["transfer"] !== undefined) {
			return WebviewBufferList(Record["transfer"]);
		}

		if (Record["arrayBuffers"] !== undefined) {
			return WebviewBufferList(Record["arrayBuffers"]);
		}
	}

	const Single = BufferBytes(Value);

	return Single ? [Single] : [];
};

export default WebviewBufferList;
