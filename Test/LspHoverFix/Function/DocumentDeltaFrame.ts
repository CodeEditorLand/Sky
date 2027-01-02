/**
 * # Sky/Test/LspHoverFix/Function/DocumentDeltaFrame.ts: builds one RPCProtocol `$acceptDocumentsAndEditorsDelta` frame with JSON arguments.
 *
 * @module Test/LspHoverFix/Function/DocumentDeltaFrame
 */

/** Builds one RPCProtocol `$acceptDocumentsAndEditorsDelta` frame (JSON args). */
export default (
	Added: any[],

	Removed: any[] = [],
): Uint8Array => {
	const Encoder = new TextEncoder();

	const MethodBytes = Encoder.encode("$acceptDocumentsAndEditorsDelta");

	const ArgsBytes = Encoder.encode(
		JSON.stringify([
			{
				addedDocuments: Added.map((Uri) => ({ uri: Uri })),
				removedDocuments: Removed,
			},
		]),
	);

	const Frame = new Uint8Array(7 + MethodBytes.length + 4 + ArgsBytes.length);

	Frame[0] = 1; // RequestJSONArgs

	Frame[4] = 1; // req id

	Frame[5] = 1; // rpcId

	Frame[6] = MethodBytes.length;

	Frame.set(MethodBytes, 7);

	const ArgsOffset = 7 + MethodBytes.length;

	Frame[ArgsOffset] = (ArgsBytes.length >>> 24) & 0xff;

	Frame[ArgsOffset + 1] = (ArgsBytes.length >>> 16) & 0xff;

	Frame[ArgsOffset + 2] = (ArgsBytes.length >>> 8) & 0xff;

	Frame[ArgsOffset + 3] = ArgsBytes.length & 0xff;

	Frame.set(ArgsBytes, ArgsOffset + 4);

	return Frame;
};
