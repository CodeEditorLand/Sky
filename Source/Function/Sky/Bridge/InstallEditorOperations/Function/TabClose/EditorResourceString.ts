/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/TabClose/EditorResourceString.ts: reads the resource string of one workbench editor input.
 *
 * @module Bridge/InstallEditorOperations/Function/TabClose/EditorResourceString
 */

/** Reads the resource string of one workbench editor input. */
export default (Editor: any): string => {
	try {
		return (
			Editor?.resource?.toString?.() ??
			Editor?.editorInput?.resource?.toString?.() ??
			""
		);
	} catch {
		return "";
	}
};
