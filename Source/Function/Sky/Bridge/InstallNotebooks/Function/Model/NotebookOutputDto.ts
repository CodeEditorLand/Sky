/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/NotebookOutputDto.ts: maps one workbench output (DTO or model) to the ext-host output DTO
 *
 * @module Bridge/InstallNotebooks/Function/Model/NotebookOutputDto
 */

import NotebookOutputItemDto from "./NotebookOutputItemDto.js";

/** Maps one workbench output (DTO or model) to the ext-host output DTO. */
const NotebookOutputDto = (Output: any): any => {
	return {
		items: (Array.isArray(Output?.outputs)
			? Output.outputs
			: Array.isArray(Output?.items)
				? Output.items
				: []
		).map(NotebookOutputItemDto),

		metadata: Output?.metadata ?? {},

		outputId: Output?.outputId ?? Output?.id ?? "",
	};
};

export default NotebookOutputDto;

