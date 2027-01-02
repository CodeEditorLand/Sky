/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Edit/BuildTextEdit.ts: converts one text edit into the upstream `TextEdit` shape.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Edit/BuildTextEdit
 */

import NormalizeTextEditRange from "./NormalizeTextEditRange.js";
import NormalizeTextEditText from "./NormalizeTextEditText.js";

/** Converts one text edit into the upstream `TextEdit` shape. */
export default (Edit: any): any => {
	const TextEdit: any = {
		range: NormalizeTextEditRange(Edit),

		text: NormalizeTextEditText(Edit),
	};

	if (Edit?.insertAsSnippet === true) TextEdit.insertAsSnippet = true;

	if (Edit?.keepWhitespace === true) TextEdit.keepWhitespace = true;

	if (typeof Edit?.eol === "number") TextEdit.eol = Edit.eol;

	return TextEdit;
};
