/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/SemanticToken/SemanticTokenRangePositions.ts: returns the zero-based start/end positions forwarded for range tokens.
 *
 * @module Bridge/InstallLanguageFeatures/Function/SemanticToken/SemanticTokenRangePositions
 */

/** The zero-based start/end positions forwarded for range tokens. */
export default (
	Range: any,
): {
	end: { line: number; character: number };

	start: { line: number; character: number };
} => {
	const Start = Range?.getStartPosition?.() ?? Range?.start ?? null;

	const End = Range?.getEndPosition?.() ?? Range?.end ?? null;

	const StartLine = Start?.lineNumber ?? Range?.startLineNumber ?? 1;

	const StartColumn = Start?.column ?? Range?.startColumn ?? 1;

	const EndLine = End?.lineNumber ?? Range?.endLineNumber ?? 1;

	return {
		end: {
			character: Math.max(
				0,

				(End?.column ?? Range?.endColumn ?? 1) - 1,
			),

			line: Math.max(0, EndLine - 1),
		},

		start: {
			character: Math.max(0, StartColumn - 1),

			line: Math.max(0, StartLine - 1),
		},
	};
};
