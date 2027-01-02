/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Editor/RangeListOf.ts: normalizes cell-range lists (`{ start, end }`) from arrays or envelopes
 *
 * @module Bridge/InstallNotebooks/Function/Editor/RangeListOf
 */

/** Normalizes cell-range lists (`{ start, end }`) from arrays or envelopes. */
const RangeListOf = (Value: unknown): any[] => {
	return (
		Array.isArray(Value)
			? Value
			: Array.isArray((Value as any)?.selections)
				? (Value as any).selections
				: Array.isArray((Value as any)?.ranges)
					? (Value as any).ranges
					: []
	).map((Each: any) => {
		if (
			Each &&
			typeof Each === "object" &&
			typeof Each.start === "number" &&
			typeof Each.end === "number"
		) {
			return { end: Each.end, start: Each.start };
		}

		return Each;
	});
};

export default RangeListOf;

