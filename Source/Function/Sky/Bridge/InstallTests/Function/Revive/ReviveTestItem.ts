/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Revive/ReviveTestItem.ts: revives one serialized `ITestItem`
 *
 * @module Bridge/InstallTests/Function/Revive/ReviveTestItem
 */

import ReviveURI from "./ReviveURI.js";

import ReviveRange from "./ReviveRange.js";

/** Revive one serialized `ITestItem`. */
const ReviveTestItem = (Value: any): any => {
	const Item = Value && typeof Value === "object" ? Value : {};

	// Upstream `ITestItem.Serialized` uses `extId`; accept the legacy
	// `extID`/`id` aliases emitted by older Mountain records.
	const ExtID = Item.extId ?? Item.extID ?? Item.id;

	return {
		busy: Item.busy,

		children: undefined,

		description: Item.description,

		error: Item.error,

		extId: ExtID,

		label: Item.label,

		range: Item.range ? ReviveRange(Item.range) : null,

		sortText: Item.sortText,

		tags: Array.isArray(Item.tags) ? Item.tags : [],

		uri: ReviveURI(Item.uri),
	};
};

export default ReviveTestItem;
