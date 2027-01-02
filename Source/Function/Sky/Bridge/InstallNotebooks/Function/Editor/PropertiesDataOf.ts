/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Editor/PropertiesDataOf.ts: builds `INotebookEditorPropertiesChangeData` from a Mountain or DOM payload
 *
 * @module Bridge/InstallNotebooks/Function/Editor/PropertiesDataOf
 */

import RangeListOf from "./RangeListOf.js";

/** Builds `INotebookEditorPropertiesChangeData` from a Mountain/DOM payload. */
const PropertiesDataOf = (Payload: any): any => {
	const Data: any = {};

	if (Payload?.selections !== undefined) {
		Data.selections = { selections: RangeListOf(Payload.selections) };
	}

	if (Payload?.visibleRanges !== undefined) {
		Data.visibleRanges = { ranges: RangeListOf(Payload.visibleRanges) };
	}

	return Data;
};

export default PropertiesDataOf;

