/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/OnNotebookModelContentChanged.ts: handles one workbench notebook model content event
 *
 * @module Bridge/InstallNotebooks/Function/Model/OnNotebookModelContentChanged
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import type NotebookModelBinding from "../../Type/NotebookModelBinding.js";

import NotebookOpenedHas from "./NotebookOpenedHas.js";

import ConvertNotebookRawEvents from "./ConvertNotebookRawEvents.js";

import ResyncNotebookModel from "./ResyncNotebookModel.js";

import SendNotebookModelChanged from "./SendNotebookModelChanged.js";

/** Handles one workbench notebook model content event. */
const OnNotebookModelContentChanged = (
	Binding: NotebookModelBinding,

	Event: any,
): void => {
	try {
		const RawEvents = Array.isArray(Event?.rawEvents)
			? Event.rawEvents
			: [];

		const VersionID =
			typeof Event?.versionId === "number"
				? Event.versionId
				: typeof Binding.model?.versionId === "number"
					? Binding.model.versionId
					: Binding.lastVersionId;

		// Edits made before the listener attached (model bound at versionId >
		// 0) are resynchronized on every event until the ext host knows the
		// document; the resync already includes the edit that triggered this
		// event. The ext host ignores a resync for a document it does not know
		// yet, so clearing only after `NotebookOpenedHas` never drops pre-bind
		// edits.
		if (Binding.needsCatchUp) {
			ResyncNotebookModel(Binding, VersionID);

			if (NotebookOpenedHas(Binding.uri)) Binding.needsCatchUp = false;

			return;
		}

		const Converted = ConvertNotebookRawEvents(RawEvents);

		if (Converted.rawEvents.length === 0 && !Converted.metadataChanged) {
			Binding.lastVersionId = VersionID;

			return;
		}

		Binding.phase = "Edited";

		SendNotebookModelChanged(
			Binding,

			Converted.rawEvents,

			VersionID,

			Converted.metadataChanged,

			Converted.metadata,
		);
	} catch (Caught) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Notebooks] workbench model change forward failed for ${Binding.key}: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

			{
				Source: "InstallNotebooks.ts:OnNotebookModelContentChanged",
				Tag: "sky-bridge",
			},
		);

		// Invariant: never lose an edit; fall back to a full-state resync.
		try {
			ResyncNotebookModel(Binding);
		} catch {
			/* best-effort resync */
		}
	}
};

export default OnNotebookModelContentChanged;

