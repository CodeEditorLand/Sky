/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Revive/ReviveDiffOp.ts: revives one serialized `TestsDiffOp`
 *
 * @module Bridge/InstallTests/Function/Revive/ReviveDiffOp
 */

import ReviveURI from "./ReviveURI.js";

import ReviveInternalTestItem from "./ReviveInternalTestItem.js";

import ReviveTestItemUpdate from "./ReviveTestItemUpdate.js";

/** Revive one serialized `TestsDiffOp`. */
const ReviveDiffOp = (Value: any): any => {
	if (!Value || typeof Value !== "object") return Value;

	if (Value.op === 0) {
		return {
			item: ReviveInternalTestItem(Value.item),

			op: 0,
		};
	}

	if (Value.op === 1) {
		return {
			item: ReviveTestItemUpdate(Value.item),

			op: 1,
		};
	}

	if (Value.op === 2) {
		return {
			docv: Value.docv,

			op: 2,

			uri: ReviveURI(Value.uri),
		};
	}

	if (Value.op === 3) {
		// Remove: `{ op: 3, itemId }` needs no revival.
		return { itemId: Value.itemId, op: 3 };
	}

	if (Value.op === 4) {
		// IncrementPendingExtHosts: `{ op: 4, amount }`.
		return { amount: Value.amount, op: 4 };
	}

	if (Value.op === 5) {
		// Retire: `{ op: 5, itemId }`.
		return { itemId: Value.itemId, op: 5 };
	}

	if (Value.op === 6) {
		// AddTag: `{ op: 6, tag: { id } }`.
		return { op: 6, tag: Value.tag };
	}

	if (Value.op === 7) {
		// RemoveTag: `{ op: 7, id }`.
		return { id: Value.id, op: 7 };
	}

	return Value;
};

export default ReviveDiffOp;
