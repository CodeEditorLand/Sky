/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Edit/NormalizeTextEditRange.ts: converts a VS Code 0-based or Monaco 1-based range into an upstream 1-based IRange.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Edit/NormalizeTextEditRange
 */

/** Converts a VS Code 0-based or Monaco 1-based range into an upstream 1-based IRange. */
export default (Edit: any): any => {
	const Range = Edit?.range ?? Edit?._range;

	if (!Range || typeof Range !== "object") {
		return {
			endColumn: 1,

			endLineNumber: 1,

			startColumn: 1,

			startLineNumber: 1,
		};
	}

	if (
		typeof Range.startLineNumber === "number" ||
		typeof Range.endLineNumber === "number"
	) {
		return {
			endColumn:
				typeof Range.endColumn === "number"
					? Range.endColumn
					: 1,

			endLineNumber:
				typeof Range.endLineNumber === "number"
					? Range.endLineNumber
					: 1,

			startColumn:
				typeof Range.startColumn === "number"
					? Range.startColumn
					: 1,

			startLineNumber:
				typeof Range.startLineNumber === "number"
					? Range.startLineNumber
					: 1,
		};
	}

	const Start = Range._start ?? Range.start ?? {};

	const End = Range._end ?? Range.end ?? {};

	const StartLine =
		typeof Start._line === "number"
			? Start._line
			: typeof Start.line === "number"
				? Start.line
				: 0;

	const StartCharacter =
		typeof Start._character === "number"
			? Start._character
			: typeof Start.character === "number"
				? Start.character
				: 0;

	const EndLine =
		typeof End._line === "number"
			? End._line
			: typeof End.line === "number"
				? End.line
				: 0;

	return {
		endColumn:
			(typeof End._character === "number"
				? End._character
				: typeof End.character === "number"
					? End.character
					: 0) + 1,

		endLineNumber: EndLine + 1,

		startColumn: StartCharacter + 1,

		startLineNumber: StartLine + 1,
	};
};
