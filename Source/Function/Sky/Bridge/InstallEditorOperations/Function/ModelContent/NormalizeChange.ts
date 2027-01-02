/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/ModelContent/NormalizeChange.ts: normalises one Monaco model-content change into the 1-based wire shape.
 *
 * @module Bridge/InstallEditorOperations/Function/ModelContent/NormalizeChange
 */

/** Normalises one Monaco change into the 1-based wire shape. */
export default (Change: any): any => {
	const Range = Change?.range ?? {};

	return {
		range: {
			endColumn: Range.endColumn ?? 1,

			endLineNumber: Range.endLineNumber ?? 1,

			startColumn: Range.startColumn ?? 1,

			startLineNumber: Range.startLineNumber ?? 1,
		},

		rangeLength:
			typeof Change?.rangeLength === "number"
				? Change.rangeLength
				: 0,

		rangeOffset:
			typeof Change?.rangeOffset === "number"
				? Change.rangeOffset
				: 0,

		text:
			typeof Change?.text === "string" ? Change.text : "",
	};
};
