/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/NotebookCellDto.ts: maps one workbench cell to the ext-host `NotebookCellDto` shape
 *
 * @module Bridge/InstallNotebooks/Function/Model/NotebookCellDto
 */

import NotebookCellEol from "./NotebookCellEol.js";

import NotebookCellSourceLines from "./NotebookCellSourceLines.js";

import NotebookOutputDto from "./NotebookOutputDto.js";

import NotebookURIPayload from "./NotebookURIPayload.js";

/** Maps one workbench cell to the ext-host `NotebookCellDto` shape. */
const NotebookCellDto = (Cell: any): any => {
	const Kind =
		typeof Cell?.cellKind === "number"
			? Cell.cellKind
			: typeof Cell?.kind === "number"
				? Cell.kind
				: 2;

	const Language =
		typeof Cell?.language === "string"
			? Cell.language
			: typeof Cell?.languageId === "string"
				? Cell.languageId
				: "plaintext";

	return {
		cellKind: Kind,

		eol: NotebookCellEol(Cell),

		handle: typeof Cell?.handle === "number" ? Cell.handle : 0,

		internalMetadata:
			Cell?.internalMetadata ?? Cell?.executionSummary ?? {},

		language: Language,

		metadata: Cell?.metadata ?? {},

		outputs: Array.isArray(Cell?.outputs)
			? Cell.outputs.map(NotebookOutputDto)
			: [],

		source: NotebookCellSourceLines(Cell),

		uri: NotebookURIPayload(
			Cell?.uri ?? Cell?.document ?? Cell?.documentUri ?? "",
		),
	};
};

export default NotebookCellDto;

