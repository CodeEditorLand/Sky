/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Revive/ReviveTestItemUpdate.ts: revives one serialized `ITestItemUpdate`
 *
 * @module Bridge/InstallTests/Function/Revive/ReviveTestItemUpdate
 */

import ReviveURI from "./ReviveURI.js";

import ReviveRange from "./ReviveRange.js";

/** Revive one serialized `ITestItemUpdate`. */
const ReviveTestItemUpdate = (Value: any): any => {
	const Patch = Value?.item;

	let Item: any;

	if (Patch && typeof Patch === "object") {
		Item = {};

		for (const Key of [
			"label",

			"tags",

			"busy",

			"description",

			"error",

			"sortText",
		]) {
			if (Patch[Key] !== undefined) Item[Key] = Patch[Key];
		}

		if (Patch.uri !== undefined && Patch.uri !== null) {
			Item.uri = ReviveURI(Patch.uri);
		}

		if (Patch.range !== undefined) {
			Item.range = Patch.range ? ReviveRange(Patch.range) : null;
		}
	}

	return {
		expand: Value?.expand,

		extId: Value?.extId ?? Value?.extID ?? Value?.id,

		item: Item,
	};
};

export default ReviveTestItemUpdate;
