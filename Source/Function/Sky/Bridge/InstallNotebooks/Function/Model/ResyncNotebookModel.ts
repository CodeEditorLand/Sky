/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/ResyncNotebookModel.ts: resynchronizes one bound model by replacing every ext-host cell with the workbench model current cells
 *
 * @module Bridge/InstallNotebooks/Function/Model/ResyncNotebookModel
 */

import type NotebookModelBinding from "../../Type/NotebookModelBinding.js";

import NotebookCellsChangeKind from "../../Value/NotebookCellsChangeKind.js";

import NotebookResyncDeleteCount from "../../Value/NotebookResyncDeleteCount.js";

import NotebookModelCellsDto from "./NotebookModelCellsDto.js";

import SendNotebookModelChanged from "./SendNotebookModelChanged.js";

/**
 * Resynchronizes one bound model by replacing every ext-host cell with the
 * workbench model's current cells (used when edits predate the listener or a
 * conversion fails).
 */
const ResyncNotebookModel = (
	Binding: NotebookModelBinding,

	VersionID?: number,
): void => {
	const Version =
		typeof VersionID === "number"
			? VersionID
			: typeof Binding.model?.versionId === "number"
				? Binding.model.versionId
				: Binding.lastVersionId;

	const Cells = NotebookModelCellsDto(Binding.model);

	SendNotebookModelChanged(
		Binding,

		[
			{
				changes: [[0, NotebookResyncDeleteCount, Cells]],

				kind: NotebookCellsChangeKind.ModelChange,
			},
		],

		Version,

		true,

		Binding.model?.metadata ?? {},
	);
};

export default ResyncNotebookModel;

