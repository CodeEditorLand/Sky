/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/HookNotebookModelResolver.ts: mirrors workbench dirty and save state from the notebook model resolver for known URIs
 *
 * @module Bridge/InstallNotebooks/Function/Model/HookNotebookModelResolver
 */

import NotebooksBridgeState from "../../Value/NotebooksBridgeState.js";

import ReadServices from "../Bridge/ReadServices.js";

import DispatchDOM from "../Bridge/DispatchDOM.js";

import NotifyCocoon from "../Bridge/NotifyCocoon.js";

import URIText from "../URI/URIText.js";

import NotebookOpenedHas from "./NotebookOpenedHas.js";

import NotebookURIPayload from "./NotebookURIPayload.js";

/**
 * Mirrors workbench dirty/save state from `INotebookEditorModelResolverService`
 * for URIs the ext host already knows (non-native fallback).
 */
const HookNotebookModelResolver = (): void => {
	if (NotebooksBridgeState.NotebookModelResolverHooked) return;

	try {
		const Bag = ReadServices();

		const Resolver =
			Bag?.NotebookModelResolver ??
			Bag?.NotebookEditorModelResolverService;

		if (!Resolver) return;

		if (typeof Resolver.onDidChangeDirty === "function") {
			Resolver.onDidChangeDirty((Model: any): void => {
				try {
					const URI =
						Model?.resource ?? Model?.notebook?.uri ?? Model?.uri;

					const Key = URIText(URI);

					if (
						!Key ||
						(!NotebookOpenedHas(URI) &&
							!NotebooksBridgeState.NotebookModelBindings.has(Key))
					) {
						return;
					}

					const Dirty =
						typeof Model?.isDirty === "function"
							? Boolean(Model.isDirty())
							: typeof Resolver.isDirty === "function"
								? Boolean(Resolver.isDirty(URI))
								: true;

					void NotifyCocoon(
						"ExtHostNotebookDocuments$acceptDirtyStateChanged",

						[NotebookURIPayload(URI), Dirty],
					);

					DispatchDOM("cel:notebook:dirty-changed", {
						dirty: Dirty,

						uri: NotebookURIPayload(URI),
					});
				} catch {
					/* best-effort dirty mirror */
				}
			});
		}

		if (typeof Resolver.onDidSaveNotebook === "function") {
			Resolver.onDidSaveNotebook((Resource: any): void => {
				try {
					const Key = URIText(Resource);

					if (
						!Key ||
						(!NotebookOpenedHas(Resource) &&
							!NotebooksBridgeState.NotebookModelBindings.has(Key))
					) {
						return;
					}

					void NotifyCocoon(
						"ExtHostNotebookDocuments$acceptModelSaved",

						[NotebookURIPayload(Resource)],
					);
				} catch {
					/* best-effort save mirror */
				}
			});
		}

		NotebooksBridgeState.NotebookModelResolverHooked = true;
	} catch {
		/* optional service events */
	}
};

export default HookNotebookModelResolver;

