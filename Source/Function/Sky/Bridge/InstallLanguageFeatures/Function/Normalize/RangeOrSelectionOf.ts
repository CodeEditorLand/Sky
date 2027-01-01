/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Normalize/RangeOrSelectionOf.ts: preserves a selection shape or normalizes a plain range.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Normalize/RangeOrSelectionOf
 */

import RangeOf from "./RangeOf.js";

/** Preserve a selection shape, or normalize a plain range. */
export default (Value: any): Record<string, number> | null => {
	if (!Value) return null;

	if (typeof Value.selectionStartLineNumber === "number") {
		return {
			positionColumn: Value.positionColumn ?? 1,

			positionLineNumber: Value.positionLineNumber ?? 1,

			selectionStartColumn: Value.selectionStartColumn ?? 1,

			selectionStartLineNumber: Value.selectionStartLineNumber,
		};
	}

	return RangeOf(Value);
};
