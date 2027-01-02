/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Codec/ArrayBufferReviver.ts: builds a `JSON.parse` reviver that restores ArrayBuffer/typed-array references.
 *
 * @module Bridge/InstallWebView/Function/Codec/ArrayBufferReviver
 */

import WebviewArrayBufferViewTypes from "../../Value/WebviewArrayBufferViewTypes.js";

/** Builds a `JSON.parse` reviver that restores ArrayBuffer/typed-array references. */
export default (
	ArrayBuffers: ArrayBuffer[],
): ((Key: string, Value: any) => any) | undefined => {
	if (ArrayBuffers.length === 0) return undefined;

	const BigInt64 = (globalThis as any).BigInt64Array;

	const BigUint64 = (globalThis as any).BigUint64Array;

	return (_Key: string, Value: any) => {
		if (
			Value === null ||
			typeof Value !== "object" ||
			Value["$$vscode_array_buffer_reference$$"] !== true
		) {
			return Value;
		}

		const ArrayBufferValue = ArrayBuffers[Value.index];

		if (!(ArrayBufferValue instanceof ArrayBuffer)) return Value;

		const View = Value.view;

		if (!View || typeof View !== "object") return ArrayBufferValue;

		const Offset =
			typeof View.byteOffset === "number" ? View.byteOffset : 0;

		const Length =
			typeof View.byteLength === "number" ? View.byteLength : 0;

		switch (View.type) {
			case WebviewArrayBufferViewTypes["Int8Array"]:
				return new Int8Array(ArrayBufferValue, Offset, Length / 1);

			case WebviewArrayBufferViewTypes["Uint8Array"]:
				return new Uint8Array(ArrayBufferValue, Offset, Length / 1);

			case WebviewArrayBufferViewTypes["Uint8ClampedArray"]:
				return new Uint8ClampedArray(
					ArrayBufferValue,

					Offset,

					Length / 1,
				);

			case WebviewArrayBufferViewTypes["Int16Array"]:
				return new Int16Array(ArrayBufferValue, Offset, Length / 2);

			case WebviewArrayBufferViewTypes["Uint16Array"]:
				return new Uint16Array(ArrayBufferValue, Offset, Length / 2);

			case WebviewArrayBufferViewTypes["Int32Array"]:
				return new Int32Array(ArrayBufferValue, Offset, Length / 4);

			case WebviewArrayBufferViewTypes["Uint32Array"]:
				return new Uint32Array(ArrayBufferValue, Offset, Length / 4);

			case WebviewArrayBufferViewTypes["Float32Array"]:
				return new Float32Array(ArrayBufferValue, Offset, Length / 4);

			case WebviewArrayBufferViewTypes["Float64Array"]:
				return new Float64Array(ArrayBufferValue, Offset, Length / 8);

			case WebviewArrayBufferViewTypes["BigInt64Array"]:
				return typeof BigInt64 === "function"
					? new BigInt64(ArrayBufferValue, Offset, Length / 8)
					: Value;

			case WebviewArrayBufferViewTypes["BigUint64Array"]:
				return typeof BigUint64 === "function"
					? new BigUint64(ArrayBufferValue, Offset, Length / 8)
					: Value;

			default:
				return ArrayBufferValue;
		}
	};
};
