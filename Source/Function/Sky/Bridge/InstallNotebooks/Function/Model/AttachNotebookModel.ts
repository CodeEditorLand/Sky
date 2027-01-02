/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/AttachNotebookModel.ts: attaches one `onDidChangeContent` listener to a workbench notebook model
 *
 * @module Bridge/InstallNotebooks/Function/Model/AttachNotebookModel
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import type NotebookModelBinding from "../../Type/NotebookModelBinding.js";

import NotebooksBridgeState from "../../Value/NotebooksBridgeState.js";

import URIText from "../URI/URIText.js";

import NotebookOpenedHas from "./NotebookOpenedHas.js";

import NotebookURIPayload from "./NotebookURIPayload.js";

import OnNotebookModelContentChanged from "./OnNotebookModelContentChanged.js";

import ResyncNotebookModel from "./ResyncNotebookModel.js";

/** Attaches one `onDidChangeContent` listener to a workbench notebook model. */
const AttachNotebookModel = (Model: any): void => {
	try {
		if (!Model || typeof Model !== "object") return;

		if (typeof Model.onDidChangeContent !== "function") return;

		if (NotebooksBridgeState.BoundNotebookModels.has(Model)) return;

		const URI = Model.uri;

		const Key = URIText(URI);

		const Binding: NotebookModelBinding = {
			dispose: () => {},

			key: Key,

			lastVersionId:
				typeof Model.versionId === "number" ? Model.versionId : 0,

			model: Model,

			needsCatchUp:
				typeof Model.versionId === "number" && Model.versionId > 0,

			payload: NotebookURIPayload(URI),

			phase: "Opened",

			uri: URI,
		};

		const Disposable = Model.onDidChangeContent((Event: any): void =>
			OnNotebookModelContentChanged(Binding, Event),
		);

		Binding.dispose =
			typeof Disposable === "function"
				? Disposable
				: () => {
						try {
							Disposable?.dispose?.();
						} catch {
							/* best-effort disposal */
						}
					};

		NotebooksBridgeState.BoundNotebookModels.set(Model, Binding);

		if (Key) NotebooksBridgeState.NotebookModelBindings.set(Key, Binding);

		// Catch up edits made before the listener attached when the ext host
		// already knows the document; otherwise the first content event or the
		// opened event resynchronizes.
		if (Binding.needsCatchUp && Key && NotebookOpenedHas(URI)) {
			Binding.needsCatchUp = false;

			ResyncNotebookModel(Binding, Binding.lastVersionId);
		}
	} catch (Caught) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Notebooks] workbench model bind failed: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

			{
				Source: "InstallNotebooks.ts:AttachNotebookModel",
				Tag: "sky-bridge",
			},
		);
	}
};

export default AttachNotebookModel;

