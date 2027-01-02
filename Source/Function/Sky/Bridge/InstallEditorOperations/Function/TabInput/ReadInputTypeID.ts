/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/TabInput/ReadInputTypeID.ts: reads a workbench editor input's `typeId`.
 *
 * @module Bridge/InstallEditorOperations/Function/TabInput/ReadInputTypeID
 */

/** Reads a workbench editor input's `typeId`. */
export default (Input: any): string =>
	typeof Input?.typeId === "string" ? Input.typeId : "";
