/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/ApplyTextEdits/ConvertEditsToOperations.ts: converts VS Code 0-based or Monaco 1-based edit ranges into Monaco edit operations.
 *
 * @module Bridge/InstallEditorOperations/Function/ApplyTextEdits/ConvertEditsToOperations
 */

/** Converts VS Code 0-based or Monaco 1-based edit ranges into Monaco edit operations. */
export default (Edits: any[]): any[] => {
	// Convert to Monaco edit operations (1-based ranges). Handles VS Code
	// 0-based ranges (_start._line) and Monaco 1-based ranges.
	const ReadLine = (Value: any, Fallback: number): number =>
		typeof Value?._line === "number"
			? Value._line + 1
			: typeof Value?.line === "number"
				? Value.line + 1
				: Fallback;

	const ReadColumn = (Value: any, Fallback: number): number =>
		typeof Value?._character === "number"
			? Value._character + 1
			: typeof Value?.character === "number"
				? Value.character + 1
				: Fallback;

	const Operations = Edits.filter((E: any) => E && typeof E === "object").map(
		(E: any) => {
			const R = E.range ?? E._range ?? {};

			const S = R._start ?? R.start ?? {};

			const En = R._end ?? R.end ?? {};

			return {
				forceMoveMarkers: true,

				range: {
					endColumn: R.endColumn ?? ReadColumn(En, 1),
					endLineNumber: R.endLineNumber ?? ReadLine(En, 1),
					startColumn: R.startColumn ?? ReadColumn(S, 1),
					startLineNumber: R.startLineNumber ?? ReadLine(S, 1),
				},

				text: E.text ?? E._newText ?? E.newText ?? "",
			};
		},
	);

	return Operations;
};
