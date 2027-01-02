/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Codec/SplitWebviewEvent.ts: splits a workbench `onMessage` event (`{ message, transfer }`) into its message and transfer list.
 *
 * @module Bridge/InstallWebView/Function/Codec/SplitWebviewEvent
 */

/** Splits a workbench `onMessage` event (`{ message, transfer }`) into its message and transfer list. */
export default (
	Raw: unknown,
): {
	message: unknown;

	transfer: unknown;
} => {
	if (
		Raw &&
		typeof Raw === "object" &&
		!Array.isArray(Raw) &&
		Object.prototype.hasOwnProperty.call(Raw, "message") &&
		(Object.prototype.hasOwnProperty.call(Raw, "transfer") ||
			Object.prototype.hasOwnProperty.call(Raw, "arrayBuffers"))
	) {
		const Record = Raw as Record<string, unknown>;

		return {
			message: Record["message"],

			transfer: Record["transfer"] ?? Record["arrayBuffers"],
		};
	}

	return { message: Raw, transfer: undefined };
};
