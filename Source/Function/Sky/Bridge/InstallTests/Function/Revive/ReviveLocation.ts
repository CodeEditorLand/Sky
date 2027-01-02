/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Revive/ReviveLocation.ts: revives one serialized `IRichLocation`
 *
 * @module Bridge/InstallTests/Function/Revive/ReviveLocation
 */

import ReviveURI from "./ReviveURI.js";

import ReviveRange from "./ReviveRange.js";

/** Revive one serialized `IRichLocation`. */
const ReviveLocation = (Value: any): any => {
	if (!Value || typeof Value !== "object") return undefined;

	const URI = ReviveURI(Value.uri ?? Value.resource);

	const Range = Value.range ? ReviveRange(Value.range) : undefined;

	if (!URI && !Range) return undefined;

	return { range: Range, uri: URI };
};

export default ReviveLocation;
