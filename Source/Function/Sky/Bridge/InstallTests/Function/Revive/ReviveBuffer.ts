/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Revive/ReviveBuffer.ts: revives one serialized `VSBuffer` or string into the workbench buffer
 *
 * @module Bridge/InstallTests/Function/Revive/ReviveBuffer
 */

import DecodeBase64 from "@codeeditorland/common/Target/Function/DecodeBase64.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

/** Revive one serialized `VSBuffer` (or string) into the workbench buffer. */
const ReviveBuffer = (Value: any): any => {
	if (Value === undefined || Value === null) return null;

	const VSBuffer = ReadCelService<any>(CelServiceKey.VSBuffer);

	if (!VSBuffer) return null;

	try {
		if (typeof Value === "string") return VSBuffer.fromString(Value);

		if (Value instanceof Uint8Array) return VSBuffer.wrap(Value);

		if (Array.isArray(Value)) return VSBuffer.wrap(Uint8Array.from(Value));

		if (Value && typeof Value === "object") {
			const Bytes = Value.buffer ?? Value.data ?? Value.bytes;

			if (Bytes instanceof Uint8Array) return VSBuffer.wrap(Bytes);

			if (Array.isArray(Bytes)) {
				return VSBuffer.wrap(Uint8Array.from(Bytes));
			}

			if (typeof Bytes === "string") {
				const Decoded = DecodeBase64(Bytes);

				if (Decoded) return VSBuffer.wrap(Decoded);
			}

			if (
				Bytes &&
				typeof Bytes === "object" &&
				Bytes.data !== undefined
			) {
				return ReviveBuffer({ buffer: Bytes.data });
			}

			if (Bytes && typeof Bytes === "object") {
				const Numeric = Object.keys(Bytes)
					.filter((Key) => /^\d+$/.test(Key))
					.sort((A, B) => Number(A) - Number(B))
					.map((Key) => Number(Bytes[Key]));

				if (Numeric.length) {
					return VSBuffer.wrap(Uint8Array.from(Numeric));
				}
			}

			if (typeof Value.value === "string") {
				return VSBuffer.fromString(Value.value);
			}
		}
	} catch {
		/* fall through to the string coercion below */
	}

	if (Value && typeof Value === "object") return null;

	try {
		return VSBuffer.fromString(String(Value ?? ""));
	} catch {
		return null;
	}
};

export default ReviveBuffer;
