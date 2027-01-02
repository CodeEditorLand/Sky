/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Editor/BindEditor.ts: attaches selection and visible-range senders to one workbench notebook editor
 *
 * @module Bridge/InstallNotebooks/Function/Editor/BindEditor
 */

import NotebooksBridgeState from "../../Value/NotebooksBridgeState.js";

import DispatchDOM from "../Bridge/DispatchDOM.js";

import ForwardEditorProperties from "./ForwardEditorProperties.js";

/**
 * Attaches selection/visible-range senders to one workbench notebook editor so
 * workbench changes reach the Sky DOM mirror and, in the non-native fallback,
 * the extension host.
 */
const BindEditor = (
	Editor: any,

	EditorID: string,

	NativeExtensionHostOwnsNotebooks: boolean,
): void => {
	try {
		if (!Editor || typeof Editor !== "object" || NotebooksBridgeState.BoundEditors.has(Editor)) {
			return;
		}

		NotebooksBridgeState.BoundEditors.add(Editor);

		const Send = (Kind: "selections" | "visibleRanges"): void => {
			try {
				const Payload: any = { editorId: EditorID };

				if (Kind === "selections") {
					Payload.selections =
						typeof Editor.getSelections === "function"
							? Editor.getSelections()
							: [];
				} else {
					Payload.visibleRanges = Array.isArray(Editor.visibleRanges)
						? Editor.visibleRanges
						: [];
				}

				if (!NativeExtensionHostOwnsNotebooks) {
					ForwardEditorProperties(Payload);
				}

				DispatchDOM("cel:notebook:editor-properties-changed", Payload);
			} catch {
				/* swallow - listener stays attached for later changes */
			}
		};

		if (typeof Editor.onDidChangeSelection === "function") {
			Editor.onDidChangeSelection(() => Send("selections"));
		}

		if (typeof Editor.onDidChangeVisibleRanges === "function") {
			Editor.onDidChangeVisibleRanges(() => Send("visibleRanges"));
		}
	} catch {
		/* swallow - editor service shapes vary */
	}
};

export default BindEditor;

