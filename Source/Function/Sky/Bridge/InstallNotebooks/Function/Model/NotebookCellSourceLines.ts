/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/NotebookCellSourceLines.ts: reads one cell's source as the ext-host line array
 *
 * @module Bridge/InstallNotebooks/Function/Model/NotebookCellSourceLines
 */

/** Reads one cell's source as the ext-host line array. */
const NotebookCellSourceLines = (Cell: any): string[] => {
	try {
		if (
			Cell?.textBuffer &&
			typeof Cell.textBuffer.getLinesContent === "function"
		) {
			const Lines = Cell.textBuffer.getLinesContent();

			if (Array.isArray(Lines)) {
				return Lines.map((Each: any) => String(Each));
			}
		}
	} catch {
		/* fall through to the cell value */
	}

	const Text =
		typeof Cell?.getValue === "function"
			? Cell.getValue()
			: (Cell?.source ?? Cell?.value);

	if (Array.isArray(Text)) return Text.map((Each: any) => String(Each));

	if (typeof Text === "string") return Text.split(/\r?\n/);

	return [];
};

export default NotebookCellSourceLines;

