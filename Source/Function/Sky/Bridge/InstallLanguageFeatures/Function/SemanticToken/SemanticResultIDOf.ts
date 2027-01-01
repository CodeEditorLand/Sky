/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/SemanticToken/SemanticResultIDOf.ts: reads a non-negative integer result id as a string, else `null`.
 *
 * @module Bridge/InstallLanguageFeatures/Function/SemanticToken/SemanticResultIDOf
 */

/** Reads a non-negative integer result id as a string, else `null`. */
export default (Value: any): string | null => {
	if (
		typeof Value === "number" &&
		Number.isInteger(Value) &&
		Value >= 0
	) {
		return String(Value);
	}

	if (typeof Value === "string" && /^\d+$/.test(Value)) return Value;

	return null;
};
