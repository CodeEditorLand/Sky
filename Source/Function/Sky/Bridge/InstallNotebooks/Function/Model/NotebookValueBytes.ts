/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/NotebookValueBytes.ts: extracts bytes from a VSBuffer-like, view, array or text value
 *
 * @module Bridge/InstallNotebooks/Function/Model/NotebookValueBytes
 */

/** Extracts bytes from a VSBuffer-like, view, array or text value. */
const NotebookValueBytes = (Value: unknown): Uint8Array | undefined => {
	if (Value === null || Value === undefined) return undefined;

	if (typeof Value === "string") {
		const Encoder =
			typeof TextEncoder !== "undefined" ? new TextEncoder() : undefined;

		return Encoder ? Encoder.encode(Value) : undefined;
	}

	if (typeof ArrayBuffer !== "undefined" && Value instanceof ArrayBuffer) {
		return new Uint8Array(Value);
	}

	if (ArrayBuffer.isView(Value)) {
		return new Uint8Array(
			(Value as any).buffer,

			(Value as any).byteOffset ?? 0,

			(Value as any).byteLength ?? 0,
		);
	}

	if (Array.isArray(Value)) {
		if (Value.every((Each) => typeof Each === "number")) {
			return Uint8Array.from(Value.map((Each) => Number(Each) & 0xff));
		}

		return undefined;
	}

	if (typeof Value === "object") {
		const Record = Value as Record<string, unknown>;

		for (const Field of [
			"buffer",

			"valueBytes",

			"ValueBytes",

			"bytes",

			"data",
		]) {
			const Inner = Record[Field];

			if (Inner !== undefined && Inner !== Value) {
				const Bytes = NotebookValueBytes(Inner);

				if (Bytes) return Bytes;
			}
		}

		const Keys = Object.keys(Record);

		if (
			Keys.length > 0 &&
			Keys.every(
				(Key) => /^\d+$/.test(Key) && typeof Record[Key] === "number",
			)
		) {
			const Bytes = new Uint8Array(Math.max(...Keys.map(Number)) + 1);

			for (const Key of Keys) {
				Bytes[Number(Key)] = Number(Record[Key]) & 0xff;
			}

			return Bytes;
		}
	}

	return undefined;
};

export default NotebookValueBytes;

