/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/ConvertNotebookRawEvents.ts: converts workbench raw events to the ext-host raw event shapes exactly like stock `MainThreadNotebookDocuments`
 *
 * @module Bridge/InstallNotebooks/Function/Model/ConvertNotebookRawEvents
 */

import NotebookCellsChangeKind from "../../Value/NotebookCellsChangeKind.js";

import NotebookCellDto from "./NotebookCellDto.js";

import NotebookOutputDto from "./NotebookOutputDto.js";

import NotebookOutputItemDto from "./NotebookOutputItemDto.js";

// ===== Workbench notebook model edits forwarded to the ext host (fallback) =====
//
// Non-native fallback only: stock `MainThreadNotebookDocuments` owns these
// model-change notifications in native RPC. The converter below mirrors stock
// exactly (raw event kinds 1, 2, 5, 7, 8, 9, 10, 12; kind 11 as the trailing
// metadata argument; 6/13/100 skipped) and passes the workbench model versionId
// through unchanged.

/**
 * Converts workbench raw events to the ext-host raw event shapes exactly like
 * stock `MainThreadNotebookDocuments`.
 */
const ConvertNotebookRawEvents = (
	RawEvents: any[],
): {
	metadata: any | undefined;

	metadataChanged: boolean;

	rawEvents: any[];
} => {
	const Out: any[] = [];

	let Metadata: any = undefined;

	let MetadataChanged = false;

	for (const Event of RawEvents) {
		if (!Event || typeof Event !== "object") continue;

		const Kind = Event.kind;

		if (Kind === NotebookCellsChangeKind.ModelChange) {
			Out.push({
				changes: (Array.isArray(Event.changes)
					? Event.changes
					: []
				).map((Change: any) => [
					Array.isArray(Change) ? Change[0] : 0,

					Array.isArray(Change) ? Change[1] : 0,

					(Array.isArray(Change) && Array.isArray(Change[2])
						? Change[2]
						: []
					).map(NotebookCellDto),
				]),

				kind: Kind,
			});
		} else if (Kind === NotebookCellsChangeKind.Move) {
			Out.push({
				index: Event.index,

				kind: Kind,

				length: Event.length,

				newIdx: Event.newIdx,
			});
		} else if (Kind === NotebookCellsChangeKind.Output) {
			Out.push({
				index: Event.index,

				kind: Kind,

				outputs: (Array.isArray(Event.outputs)
					? Event.outputs
					: []
				).map(NotebookOutputDto),
			});
		} else if (Kind === NotebookCellsChangeKind.OutputItem) {
			const RawItems = Array.isArray(Event.outputItems)
				? Event.outputItems
				: Array.isArray(Event.items)
					? Event.items
					: [];

			Out.push({
				append: Boolean(Event.append),

				index: Event.index,

				kind: Kind,

				outputId: Event.outputId ?? Event.id,

				outputItems: RawItems.map(NotebookOutputItemDto),
			});
		} else if (Kind === NotebookCellsChangeKind.ChangeCellLanguage) {
			Out.push({
				index: Event.index,
				kind: Kind,
				language: Event.language,
			});
		} else if (Kind === NotebookCellsChangeKind.ChangeCellMetadata) {
			Out.push({
				index: Event.index,

				kind: Kind,

				metadata: Event.metadata ?? {},
			});
		} else if (Kind === NotebookCellsChangeKind.ChangeCellContent) {
			Out.push({ index: Event.index, kind: Kind });
		} else if (
			Kind === NotebookCellsChangeKind.ChangeCellInternalMetadata
		) {
			Out.push({
				index: Event.index,

				internalMetadata: Event.internalMetadata ?? {},

				kind: Kind,
			});
		} else if (Kind === NotebookCellsChangeKind.ChangeDocumentMetadata) {
			MetadataChanged = true;

			if (Event.metadata !== undefined) Metadata = Event.metadata;
		}

		// Kinds 6 (Initialize), 13 (ChangeCellMime) and 100 (Unknown) are
		// intentionally skipped, matching stock MainThreadNotebookDocuments.
	}

	return {
		metadata: Metadata,

		metadataChanged: MetadataChanged,

		rawEvents: Out,
	};
};

export default ConvertNotebookRawEvents;

