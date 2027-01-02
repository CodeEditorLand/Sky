/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Revive/ReviveURI.ts: revives a serialized URI component into the workbench URI object
 *
 * @module Bridge/InstallTests/Function/Revive/ReviveURI
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

/** Revive a serialized URI component into the workbench URI object. */
const ReviveURI = (Value: any): any => {
	if (!Value) return undefined;

	const URI = ReadCelService<any>(CelServiceKey.URI);

	try {
		if (typeof Value === "string") {
			return typeof URI?.parse === "function" ? URI.parse(Value) : Value;
		}

		if (typeof URI?.revive === "function") return URI.revive(Value);

		if (typeof URI?.from === "function") return URI.from(Value);
	} catch {
		/* fall back to the raw value */
	}

	return Value;
};

export default ReviveURI;
