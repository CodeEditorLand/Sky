/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/TabInput/ReadInputURIText.ts: converts a URI-like value to its string form.
 *
 * @module Bridge/InstallEditorOperations/Function/TabInput/ReadInputURIText
 */

/** Converts a URI-like value to its string form. */
export default (Value: any): string => {
	try {
		if (typeof Value === "string") return Value;

		return Value?.toString?.() ?? "";
	} catch {
		return "";
	}
};
