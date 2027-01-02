/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/TabInput/ReadInputResourceText.ts: reads a workbench editor input's resource as a URI string.
 *
 * @module Bridge/InstallEditorOperations/Function/TabInput/ReadInputResourceText
 */

import ReadInputURIText from "./ReadInputURIText.js";

/** Reads a workbench editor input's resource as a URI string. */
export default (Input: any): string =>
	ReadInputURIText(Input?.resource ?? Input?.editorInput?.resource);
