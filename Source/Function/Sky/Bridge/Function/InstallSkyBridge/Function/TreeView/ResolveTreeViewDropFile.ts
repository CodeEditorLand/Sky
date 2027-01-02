/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/TreeView/ResolveTreeViewDropFile.ts: resolves the bytes of one retained drop file for a `resolveDropFileData` request.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/TreeView/ResolveTreeViewDropFile
 */

import EncodeBase64 from "./EncodeBase64.js";

import SkyBridgeState from "../../Value/SkyBridgeState.js";

/**
 * Resolve the bytes of one retained drop file for a
 * `sky://tree-view/resolveDropFileData` request. Returns `{ buffer: base64 }`
 * or `null` when the request, view or file is unknown or the file cannot be
 * read.
 */
const ResolveTreeViewDropFile = async (
	Body: any,
): Promise<{ buffer: string } | null> => {
	const DestinationViewID = String(
		Body?.destinationViewId ?? Body?.viewId ?? "",
	);

	const RequestID = Number(Body?.requestId ?? Body?.requestID);

	const DataItemID = String(
		Body?.dataItemId ?? Body?.dataItemID ?? Body?.dataId ?? "",
	);

	if (!Number.isFinite(RequestID) || !DataItemID) return null;

	const Entry = SkyBridgeState.TreeViewDropFiles.get(RequestID);

	if (!Entry) return null;

	if (
		DestinationViewID &&
		Entry.ViewID &&
		Entry.ViewID !== DestinationViewID
	) {
		return null;
	}

	const File = Entry.Files.get(DataItemID);

	if (!File) return null;

	let Raw: unknown;

	try {
		Raw = typeof File.data === "function" ? await File.data() : undefined;
	} catch {
		return null;
	}

	let Bytes: Uint8Array;

	if (Raw instanceof Uint8Array) {
		Bytes = Raw;
	} else if (Raw instanceof ArrayBuffer) {
		Bytes = new Uint8Array(Raw);
	} else if (ArrayBuffer.isView(Raw)) {
		Bytes = new Uint8Array(Raw.buffer, Raw.byteOffset, Raw.byteLength);
	} else if (Array.isArray(Raw)) {
		Bytes = Uint8Array.from(Raw as number[]);
	} else {
		return null;
	}

	return { buffer: EncodeBase64(Bytes) };
};
export default ResolveTreeViewDropFile;
