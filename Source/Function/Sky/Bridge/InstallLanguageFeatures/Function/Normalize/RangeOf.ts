/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Normalize/RangeOf.ts: copies a Monaco range into a plain IRange object.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Normalize/RangeOf
 */

/** Copy a Monaco range into a plain IRange object. */
export default (Range: any): Record<string, number> | null => {
	if (!Range) return null;

	return {
		endColumn: Range.endColumn ?? 1,

		endLineNumber: Range.endLineNumber ?? 1,

		startColumn: Range.startColumn ?? 1,

		startLineNumber: Range.startLineNumber ?? 1,
	};
};
