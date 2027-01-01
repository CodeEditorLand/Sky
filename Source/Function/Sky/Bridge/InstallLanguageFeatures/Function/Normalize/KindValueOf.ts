/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Normalize/KindValueOf.ts: reads the string value of a string or `{ value }` edit kind.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Normalize/KindValueOf
 */

/** Read the string value of a string or `{ value }` edit kind. */
export default (Value: any): string => {
	if (typeof Value === "string") return Value;

	if (typeof Value?.value === "string") return Value.value;

	return "";
};
