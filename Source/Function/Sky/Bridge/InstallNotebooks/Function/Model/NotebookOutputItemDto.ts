/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/NotebookOutputItemDto.ts: maps one workbench output item to `{ mime, valueBytes: "<base64>" }`
 *
 * @module Bridge/InstallNotebooks/Function/Model/NotebookOutputItemDto
 */

import NotebookBytesBase64 from "./NotebookBytesBase64.js";

import NotebookValueBytes from "./NotebookValueBytes.js";

/** Maps one workbench output item to `{ mime, valueBytes: "<base64>" }`. */
const NotebookOutputItemDto = (Item: any): any => {
	const MIME = typeof Item?.mime === "string" ? Item.mime : "";

	const Bytes = NotebookValueBytes(
		Item?.data ??
			Item?.valueBytes ??
			Item?.ValueBytes ??
			Item?.value ??
			Item?.Value,
	);

	const Encoded = Bytes ? NotebookBytesBase64(Bytes) : undefined;

	if (Encoded !== undefined) {
		return { mime: MIME, valueBytes: Encoded };
	}

	// Without a base64 codec, send the raw byte array: Cocoon's
	// `VSBufferOf` decodes numeric arrays as well.
	return Bytes
		? { mime: MIME, valueBytes: Array.from(Bytes) }
		: { mime: MIME };
};

export default NotebookOutputItemDto;

