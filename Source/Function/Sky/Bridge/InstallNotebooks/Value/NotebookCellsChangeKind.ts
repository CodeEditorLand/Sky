/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Value/NotebookCellsChangeKind.ts: `NotebookCellsChangeType` values from the compiled workbench enum
 *
 * @module Bridge/InstallNotebooks/Value/NotebookCellsChangeKind
 */

/** `NotebookCellsChangeType` values from the compiled workbench enum. */
const NotebookCellsChangeKind = {
	ChangeCellContent: 10,

	ChangeCellInternalMetadata: 12,

	ChangeCellLanguage: 5,

	ChangeCellMetadata: 7,

	ChangeCellMime: 13,

	ChangeDocumentMetadata: 11,

	Initialize: 6,

	ModelChange: 1,

	Move: 2,

	Output: 8,

	OutputItem: 9,

	Unknown: 100,
} as const;

export default NotebookCellsChangeKind;

