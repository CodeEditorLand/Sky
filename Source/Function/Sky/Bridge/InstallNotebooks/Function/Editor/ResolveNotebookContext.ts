/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Editor/ResolveNotebookContext.ts: resolves the workbench notebook model and editor state for one opened notebook URI
 *
 * @module Bridge/InstallNotebooks/Function/Editor/ResolveNotebookContext
 */

import ReadServices from "../Bridge/ReadServices.js";

import ReviveURI from "../URI/ReviveURI.js";

import URIText from "../URI/URIText.js";

import BindEditor from "./BindEditor.js";

/**
 * Resolves the workbench notebook model/editor state for one opened notebook
 * URI through the exposed `INotebookService` and `INotebookEditorService`.
 */
const ResolveNotebookContext = (
	URI: unknown,

	NativeExtensionHostOwnsNotebooks: boolean,
): { editorIDs: string[]; model: boolean } => {
	const Bag = ReadServices();

	const Notebook = Bag?.Notebook ?? Bag?.NotebookService;

	const Editors = Bag?.NotebookEditor ?? Bag?.NotebookEditorService;

	const Target = URIText(URI);

	const EditorIDs: string[] = [];

	try {
		const List = Editors?.listNotebookEditors?.();

		if (Array.isArray(List)) {
			for (const Editor of List) {
				const EditorURI = URIText(
					Editor?.getViewModel?.()?.notebookDocument?.uri,
				);

				if (
					EditorURI &&
					Target &&
					(EditorURI === Target ||
						EditorURI.endsWith(Target) ||
						Target.endsWith(EditorURI))
				) {
					const ID = Editor?.getId?.();

					if (typeof ID === "string" && ID.length > 0) {
						EditorIDs.push(ID);

						BindEditor(
							Editor,

							ID,

							NativeExtensionHostOwnsNotebooks,
						);
					}
				}
			}
		}
	} catch {
		/* the editor service may not be populated yet */
	}

	let Model = false;

	try {
		Model = Boolean(Notebook?.getNotebookTextModel?.(ReviveURI(URI)));
	} catch {
		Model = false;
	}

	return { editorIDs: EditorIDs, model: Model };
};

export default ResolveNotebookContext;

