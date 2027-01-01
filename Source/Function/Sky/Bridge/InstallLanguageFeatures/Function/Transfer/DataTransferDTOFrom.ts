/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Transfer/DataTransferDTOFrom.ts: converts the workbench's `VSDataTransfer` into the ext-host DTO.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Transfer/DataTransferDTOFrom
 */

import Base64Of from "./Base64Of.js";

/** Convert the workbench's `VSDataTransfer` into the ext-host DTO. */
export default async (
	Transfer: any,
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
					let Data: string | undefined;

					try {
						Data =
							typeof File.data === "function"
								? Base64Of(await File.data())
								: undefined;
					} catch {
						/* file bytes unavailable - resolver fails explicitly */
						Data = undefined;
					}

					FileData = {
						data: Data,

						id: String(File.id ?? Item.id ?? ""),

						name: String(File.name ?? ""),

						uri: File.uri,
					};
				}
			} catch {
				/* a throwing asFile() degrades to a plain string item */
			}

			const DTO: Record<string, unknown> = {
				asString: AsString,

				fileData: FileData,

				id: String(Item.id ?? `${Type}-${Items.length}`),
			};

			if (Type.toLowerCase() === "text/uri-list") {
				DTO["uriListData"] = AsString.split(/\r?\n/).filter(
					(Line: string) =>
						Line.length > 0 && !Line.startsWith("#"),
				);
			}

			Items.push([Type, DTO]);
		}
	} catch {
		/* malformed transfer - return what was collected */
	}

	return { items: Items };
};
