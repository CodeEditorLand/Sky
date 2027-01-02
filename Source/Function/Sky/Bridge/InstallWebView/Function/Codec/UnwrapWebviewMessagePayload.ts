/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Codec/UnwrapWebviewMessagePayload.ts: unwraps a legacy `{ message, buffers | transfer | arrayBuffers }` payload.
 *
 * @module Bridge/InstallWebView/Function/Codec/UnwrapWebviewMessagePayload
 */

/**
 * Unwraps a legacy `{ message, buffers | transfer | arrayBuffers }` payload
 * into the message value and its raw buffer list.
 */
export default (
	RawMessage: unknown,

	RawBuffers: unknown,
): { message: unknown; buffers: unknown } => {
	if (
		RawMessage &&
		typeof RawMessage === "object" &&
		!Array.isArray(RawMessage) &&
		Object.prototype.hasOwnProperty.call(RawMessage, "message") &&
		(Object.prototype.hasOwnProperty.call(RawMessage, "buffers") ||
			Object.prototype.hasOwnProperty.call(RawMessage, "transfer") ||
			Object.prototype.hasOwnProperty.call(RawMessage, "arrayBuffers"))
	) {
		const Record = RawMessage as Record<string, unknown>;

		const WrappedBuffers =
			Record["buffers"] ?? Record["transfer"] ?? Record["arrayBuffers"];

		return {
			buffers: (
				Array.isArray(RawBuffers)
					? RawBuffers.length > 0
					: RawBuffers !== undefined && RawBuffers !== null
			)
				? RawBuffers
				: (WrappedBuffers ?? RawBuffers),

			message: Record["message"],
		};
	}

	return { buffers: RawBuffers, message: RawMessage };
};
