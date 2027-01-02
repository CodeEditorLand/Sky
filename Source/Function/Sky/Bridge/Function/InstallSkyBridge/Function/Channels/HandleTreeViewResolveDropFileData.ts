/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Channels/HandleTreeViewResolveDropFileData.ts: answers `sky://tree-view/resolveDropFileData` UI requests with retained drop-file bytes.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Channels/HandleTreeViewResolveDropFileData
 */

import ResolveUIRequest from "../ResolveUIRequest.js";
import ResolveTreeViewDropFile from "../TreeView/ResolveTreeViewDropFile.js";

// ---- Tree view drop-file data ----
// The vanilla ext host asks for the bytes behind a `DataTransferFile`
// through `MainThreadTreeViewsShape/$resolveDropFileData`. Cocoon relays
// that to Mountain, which forwards it here as a UI request. `handleDrop`
// retained each `asFile()` result under the same `requestId`, so answer
// with base64 bytes (Cocoon revives them into a `VSBuffer`) or `null`.
/** Answers `sky://tree-view/resolveDropFileData` UI requests with retained drop-file bytes. */
const HandleTreeViewResolveDropFileData = (RawPayload: any): void => {
	const RequestIdentifier =
		RawPayload?.RequestIdentifier ?? RawPayload?.requestIdentifier;

	if (typeof RequestIdentifier !== "string" || !RequestIdentifier) {
		return;
	}

	const Body = RawPayload?.Payload ?? RawPayload;

	void (async () => {
		let Result: { buffer: string } | null = null;

		try {
			Result = await ResolveTreeViewDropFile(Body);
		} catch {
			Result = null;
		}

		await ResolveUIRequest(RequestIdentifier, Result);
	})();
};

export default HandleTreeViewResolveDropFileData;
