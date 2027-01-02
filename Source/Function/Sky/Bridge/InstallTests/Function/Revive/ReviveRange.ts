/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Revive/ReviveRange.ts: revives one serialized `IRange` into the workbench range object
 *
 * @module Bridge/InstallTests/Function/Revive/ReviveRange
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import RevivedRange from "../../Class/RevivedRange.js";

/** Revive one serialized `IRange`. */
const ReviveRange = (Value: any): any => {
	if (!Value || typeof Value !== "object") return null;

	if (
		typeof Value.startLineNumber !== "number" ||
		typeof Value.startColumn !== "number" ||
		typeof Value.endLineNumber !== "number" ||
		typeof Value.endColumn !== "number"
	) {
		return null;
	}

	const RangeCtor = ReadCelService<any>(CelServiceKey.Range);

	if (typeof RangeCtor === "function") {
		try {
			return new RangeCtor(
				Value.startLineNumber,

				Value.startColumn,

				Value.endLineNumber,

				Value.endColumn,
			);
		} catch {
			/* fall back to the minimal range below */
		}
	}

	return new RevivedRange(
		Value.startLineNumber,

		Value.startColumn,

		Value.endLineNumber,

		Value.endColumn,
	);
};

export default ReviveRange;
