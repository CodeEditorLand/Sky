/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/TreeView/EncodeBase64.ts: base64-encodes a byte view without relying on Node's `Buffer`.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/TreeView/EncodeBase64
 */

import EncodeBytesBase64 from "@codeeditorland/common/Target/Function/EncodeBytesBase64.js";

/** Base64-encode a byte view without relying on Node's `Buffer` in the webview. */
const EncodeBase64 = (Bytes: Uint8Array): string => {
	try {
		return EncodeBytesBase64(Bytes);
	} catch {
		return "";
	}
};

export default EncodeBase64;
