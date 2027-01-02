/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/TabClose/ListEditorGroups.ts: lists the live workbench editor groups.
 *
 * @module Bridge/InstallEditorOperations/Function/TabClose/ListEditorGroups
 */

/** Lists the live workbench editor groups. */
export default (EditorGroups: any): any[] =>
	Array.isArray(EditorGroups?.groups) ? EditorGroups.groups : [];
