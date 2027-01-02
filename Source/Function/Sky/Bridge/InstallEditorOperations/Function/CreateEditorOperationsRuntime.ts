/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/CreateEditorOperationsRuntime.ts: creates the per-install runtime state and dependency ports shared by the editor-operations leaves.
 *
 * @module Bridge/InstallEditorOperations/Function/CreateEditorOperationsRuntime
 */

import type EditorOperationsRuntime from "../Type/EditorOperationsRuntime.js";
import type InstallEditorOperationsDependencies from "../Type/InstallEditorOperationsDependencies.js";

/** Creates the per-install runtime state and dependency ports shared by the editor-operations leaves. */
export default (
	Dependencies: InstallEditorOperationsDependencies,
): EditorOperationsRuntime => ({
	Dependencies,

	CodeEditorEventsAttached: false,

	ModelContentAttached: false,

	SaveAttached: false,

	DiffAttached: false,

	VisibleEditorsAttached: false,

	TabsAttached: false,

	InsetEditorCloseAttached: false,

	InsetGroupCloseAttached: false,

	DataChannelAttached: false,

	InsetRecords: new Map<string, any>(),
});
