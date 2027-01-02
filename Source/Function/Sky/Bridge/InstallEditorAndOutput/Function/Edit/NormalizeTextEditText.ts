/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Edit/NormalizeTextEditText.ts: reads the replacement text of a text edit across wire spellings.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Edit/NormalizeTextEditText
 */

/** Reads the replacement text of a text edit across wire spellings. */
export default (Edit: any): string => {
	const Value = Edit?.text ?? Edit?.newText ?? Edit?._newText;

	return typeof Value === "string" ? Value : "";
};
