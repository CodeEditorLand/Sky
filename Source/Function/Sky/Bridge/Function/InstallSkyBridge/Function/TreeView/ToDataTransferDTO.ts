/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/TreeView/ToDataTransferDTO.ts: converts the workbench `VSDataTransfer` into the extHost `DataTransferDTO`.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/TreeView/ToDataTransferDTO
 */

import SkyBridgeState from "../../Value/SkyBridgeState.js";
import URIListMIME from "../../Value/URIListMIME.js";

/**
 * Convert the workbench's `VSDataTransfer` (an iterable of `[mime, item]`)
 * into the `DataTransferDTO` the ext host expects. File payloads carry
 * `fileData`; each `asFile()` result is retained under `RequestID` and its
 * `fileData.id` so the reverse `$resolveDropFileData` path can read its bytes.
 */
const ToDataTransferDTO = async (
	Transfer: any,

	RequestID: number,

	ViewID: string,
): Promise<{ items: Array<[string, Record<string, unknown>]> }> => {
	const Items: Array<[string, Record<string, unknown>]> = [];

	if (!Transfer || typeof Transfer[Symbol.iterator] !== "function") {
		return { items: Items };
	}

	try {
		for (const Entry of Transfer) {
			if (!Array.isArray(Entry) || Entry.length < 2) continue;

			const Type = String(Entry[0] ?? "");

			const Item = (Entry[1] ?? {}) as any;

			let AsString = "";

			try {
				AsString =
					typeof Item.asString === "function"
						? String(await Item.asString())
						: String(Item.value ?? "");
			} catch {
				AsString = "";
			}

			let FileData: unknown;

			try {
				const File =
					typeof Item.asFile === "function"
						? Item.asFile()
						: undefined;

				if (File) {
					const DataItemID = String(File.id ?? Item.id ?? "");

					FileData = {
						id: DataItemID,

						name: String(File.name ?? ""),

						uri: File.uri,
					};

					if (DataItemID) {
						let Bucket =
							SkyBridgeState.TreeViewDropFiles.get(RequestID);

						if (!Bucket) {
							Bucket = { Files: new Map(), ViewID };

							SkyBridgeState.TreeViewDropFiles.set(
								RequestID,
								Bucket,
							);
						}

						Bucket.Files.set(DataItemID, File);
					}
				}
			} catch {
				/* a throwing asFile() degrades to a plain string item */
			}

			const DTO: Record<string, unknown> = {
				asString: AsString,

				fileData: FileData,

				id: String(Item.id ?? `${Type}-${Items.length}`),
			};

			if (Type.toLowerCase() === URIListMIME) {
				DTO["uriListData"] = AsString.split(/\r?\n/).filter(
					(Line) => Line.length > 0 && !Line.startsWith("#"),
				);
			}

			Items.push([Type, DTO]);
		}
	} catch {
		/* malformed transfer - return what was collected */
	}

	return { items: Items };
};

export default ToDataTransferDTO;
