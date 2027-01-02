/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Editor/ForwardEditorProperties.ts: forwards one editor-properties snapshot to Cocoon (non-native fallback)
 *
 * @module Bridge/InstallNotebooks/Function/Editor/ForwardEditorProperties
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import NotifyCocoon from "../Bridge/NotifyCocoon.js";

import PropertiesDataOf from "./PropertiesDataOf.js";

/** Forwards one editor-properties snapshot to Cocoon (non-native fallback). */
const ForwardEditorProperties = (
	Payload: any,

	EditorIDOverride?: string,
): void => {
	try {
		const EditorID = String(
			EditorIDOverride ?? Payload?.editorId ?? Payload?.id ?? "",
		);

		if (!EditorID) return;

		const Data = PropertiesDataOf(Payload);

		if (Data.selections || Data.visibleRanges) {
			void NotifyCocoon(
				"ExtHostNotebookEditors$acceptEditorPropertiesChanged",

				[EditorID, Data],
			);
		}

		const ViewColumn = Payload?.viewColumn;

		if (typeof ViewColumn === "number" && Number.isFinite(ViewColumn)) {
			void NotifyCocoon(
				"ExtHostNotebookEditors$acceptEditorViewColumns",

				[{ [EditorID]: ViewColumn }],
			);
		}
	} catch (Caught) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Notebooks] editor properties forward failed: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

			{
				Source: "InstallNotebooks.ts:ForwardEditorProperties",
				Tag: "sky-bridge",
			},
		);
	}
};

export default ForwardEditorProperties;

