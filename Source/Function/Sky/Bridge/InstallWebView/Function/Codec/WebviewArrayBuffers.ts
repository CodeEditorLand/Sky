/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Codec/WebviewArrayBuffers.ts: copies byte arrays into freshly owned ArrayBuffers.
 *
 * @module Bridge/InstallWebView/Function/Codec/WebviewArrayBuffers
 */

/** Copies byte arrays into freshly owned ArrayBuffers. */
export default (BytesList: Uint8Array[]): ArrayBuffer[] => {
	return BytesList.map((Bytes) => {
		const Copy = new Uint8Array(Bytes.byteLength);

		Copy.set(Bytes);

		return Copy.buffer;
	});
};
