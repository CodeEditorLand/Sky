/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/NotebookCellEol.ts: reads one cell's EOL from its text buffer
 *
 * @module Bridge/InstallNotebooks/Function/Model/NotebookCellEol
 */

/** Reads one cell's EOL from its text buffer. */
const NotebookCellEol = (Cell: any): string => {
	try {
		if (Cell?.textBuffer && typeof Cell.textBuffer.getEOL === "function") {
			const Eol = Cell.textBuffer.getEOL();

			if (typeof Eol === "string" && Eol.length > 0) return Eol;
		}
	} catch {
		/* default */
	}

	return "\n";
};

export default NotebookCellEol;

