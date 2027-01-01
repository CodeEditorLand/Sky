/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Normalize/Position0.ts: converts Monaco's one-based position to the zero-based wire position.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Normalize/Position0
 */

/** Convert Monaco's one-based position to the zero-based wire position. */
export default (Position: any): { line: number; character: number } => ({
	character: Math.max(0, (Position?.column ?? 1) - 1),

	line: Math.max(0, (Position?.lineNumber ?? 1) - 1),
});
