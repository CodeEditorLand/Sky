/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Revive/ReviveInternalTestItem.ts: revives one serialized `InternalTestItem`
 *
 * @module Bridge/InstallTests/Function/Revive/ReviveInternalTestItem
 */

import ReviveTestItem from "./ReviveTestItem.js";

/** Revive one serialized `InternalTestItem`. */
const ReviveInternalTestItem = (Value: any): any => {
	const Item = ReviveTestItem(Value?.item);

	const ExtID = String(Item.extId ?? "");

	const Delimiter = ExtID.indexOf("\u0000");

	return {
		controllerID: String(
			Value?.controllerId ??
				Value?.controllerID ??
				(Delimiter === -1 ? ExtID : ExtID.slice(0, Delimiter)),
		),

		expand: typeof Value?.expand === "number" ? Value.expand : 0,

		item: Item,
	};
};

export default ReviveInternalTestItem;
