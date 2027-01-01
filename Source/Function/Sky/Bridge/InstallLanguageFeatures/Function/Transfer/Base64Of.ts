/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Transfer/Base64Of.ts: base64-encodes a workbench `File.data()` result for the IPC DTO.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Transfer/Base64Of
 */

import EncodeBytesBase64 from "@codeeditorland/common/Target/Function/EncodeBytesBase64.js";

/** Base64-encode a workbench `File.data()` result for the IPC DTO. */
export default (Data: any): string | undefined => {
	if (!Data) return undefined;

	let Bytes: Uint8Array | undefined;

	try {
		if (Data instanceof Uint8Array) {
			Bytes = Data;
		} else if (ArrayBuffer.isView(Data)) {
			Bytes = new Uint8Array(
				Data.buffer,

				Data.byteOffset,

				Data.byteLength,
			);
		} else if (Data instanceof ArrayBuffer) {
			Bytes = new Uint8Array(Data);
		} else if (
			typeof Data !== "string" &&
			typeof Data?.length === "number"
		) {
			Bytes = Uint8Array.from(
				Data as ArrayLike<number>,

				(Each: any) => Number(Each) & 0xff,
			);
		}
	} catch {
		Bytes = undefined;
	}

	if (!Bytes) return undefined;

	try {
		return EncodeBytesBase64(Bytes);
	} catch {
		return undefined;
	}
};
