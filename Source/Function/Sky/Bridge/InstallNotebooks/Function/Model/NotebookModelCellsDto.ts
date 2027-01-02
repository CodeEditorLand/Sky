/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/NotebookModelCellsDto.ts: maps every cell of a workbench model to the ext-host cell DTO list
 *
 * @module Bridge/InstallNotebooks/Function/Model/NotebookModelCellsDto
 */

import NotebookCellDto from "./NotebookCellDto.js";

/** Maps every cell of a workbench model to the ext-host cell DTO list. */
const NotebookModelCellsDto = (Model: any): any[] => {
	return (Array.isArray(Model?.cells) ? Model.cells : []).map(
		NotebookCellDto,
	);
};

export default NotebookModelCellsDto;

