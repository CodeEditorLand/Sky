/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/BindNotebookModels.ts: binds every workbench notebook model and hooks model add/remove and services-ready rebinding
 *
 * @module Bridge/InstallNotebooks/Function/Model/BindNotebookModels
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { OnServicesReady } from "../../../ServiceReadiness.js";

import NotebooksBridgeState from "../../Value/NotebooksBridgeState.js";

import ReadServices from "../Bridge/ReadServices.js";

import URIText from "../URI/URIText.js";

import AttachNotebookModel from "./AttachNotebookModel.js";

import DetachNotebookModel from "./DetachNotebookModel.js";

import HookNotebookModelResolver from "./HookNotebookModelResolver.js";

import ResyncNotebookModel from "./ResyncNotebookModel.js";

/**
 * Binds every workbench notebook model and hooks model add/remove and
 * services-ready rebinding (idempotent; non-native fallback only).
 */
const BindNotebookModels = (): void => {
	try {
		if (
			!NotebooksBridgeState.NotebookModelOpenedHooked &&
			typeof document !== "undefined" &&
			document.addEventListener
		) {
			NotebooksBridgeState.NotebookModelOpenedHooked = true;

			// `sky://notebook/opened` is relayed as a document event before the
			// opened handler records the URI: resync any model that was bound
			// with pre-bind edits and attach listeners for a late model.
			document.addEventListener(
				"cel:notebook:opened",

				(Event: Event): void => {
					try {
						const Detail = (Event as CustomEvent).detail as any;

						const Target = URIText(Detail?.uri ?? Detail);

						for (const Binding of NotebooksBridgeState.NotebookModelBindings.values()) {
							if (!Binding.needsCatchUp) continue;

							const Bound = URIText(Binding.uri);

							if (
								Target &&
								Bound &&
								(Bound === Target ||
									Bound.endsWith(Target) ||
									Target.endsWith(Bound))
							) {
								Binding.needsCatchUp = false;

								ResyncNotebookModel(
									Binding,

									Binding.lastVersionId,
								);
							}
						}

						BindNotebookModels();
					} catch {
						/* best-effort opened resync */
					}
				},
			);
		}

		if (!NotebooksBridgeState.NotebookModelServicesReadyHooked) {
			NotebooksBridgeState.NotebookModelServicesReadyHooked = true;

			OnServicesReady(
				() => {
					try {
						BindNotebookModels();
					} catch {
						/* best-effort rebind */
					}
				},

				{ Once: false },
			);
		}

		const Bag = ReadServices();

		const Notebook = Bag?.Notebook ?? Bag?.NotebookService;

		HookNotebookModelResolver();

		if (!Notebook) return;

		if (!NotebooksBridgeState.NotebookModelEventsHooked) {
			try {
				if (typeof Notebook.onDidAddNotebookDocument === "function") {
					Notebook.onDidAddNotebookDocument((Model: any): void =>
						AttachNotebookModel(Model),
					);
				}
			} catch {
				/* optional event */
			}

			try {
				if (
					typeof Notebook.onDidRemoveNotebookDocument === "function"
				) {
					Notebook.onDidRemoveNotebookDocument((Model: any): void =>
						DetachNotebookModel(Model),
					);
				}
			} catch {
				/* optional event */
			}

			NotebooksBridgeState.NotebookModelEventsHooked = true;
		}

		let Models: any[] = [];

		try {
			if (typeof Notebook.getNotebookTextModels === "function") {
				const Listed = Notebook.getNotebookTextModels();

				if (Listed && typeof Listed[Symbol.iterator] === "function") {
					Models = Array.from(Listed);
				}
			}
		} catch {
			Models = [];
		}

		for (const Model of Models) AttachNotebookModel(Model);
	} catch (Caught) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Notebooks] workbench model scan failed: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

			{
				Source: "InstallNotebooks.ts:BindNotebookModels",
				Tag: "sky-bridge",
			},
		);
	}
};

export default BindNotebookModels;

