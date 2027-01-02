/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/NotebookBytesBase64.ts: base64-encodes bytes, or returns `undefined` when no codec is available
 *
 * @module Bridge/InstallNotebooks/Function/Model/NotebookBytesBase64
 */

import EncodeBytesBase64 from "@codeeditorland/common/Target/Function/EncodeBytesBase64.js";

/** Base64-encodes bytes, or `undefined` when no codec is available. */
const NotebookBytesBase64 = (Bytes: Uint8Array): string | undefined => {
	try {
		return EncodeBytesBase64(Bytes);
	} catch {
		return undefined;
	}
};

export default NotebookBytesBase64;

