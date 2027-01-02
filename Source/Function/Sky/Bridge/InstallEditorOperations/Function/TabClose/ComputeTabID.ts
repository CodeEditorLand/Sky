/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/TabClose/ComputeTabID.ts: recomputes Sky's stable tab id for one group/editor pair.
 *
 * @module Bridge/InstallEditorOperations/Function/TabClose/ComputeTabID
 */

import EditorResourceString from "./EditorResourceString.js";

/** Recomputes Sky's stable tab id for one group/editor pair. */
export default (
	Group: any,

	GroupIndex: number,

	Editor: any,
): string => {
	const GroupID = Group?.id ?? GroupIndex;

	const EditorID =
		typeof Editor?.editorId === "string" ? Editor.editorId : "";

	const TypeID = typeof Editor?.typeId === "string" ? Editor.typeId : "";

	return `${GroupID}~${EditorID}-${TypeID}-${EditorResourceString(Editor)}`;
};
