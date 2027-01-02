/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Type/EditorOperationsRuntime.ts: per-install runtime state and dependency ports shared by the editor-operations leaves.
 *
 * @module Bridge/InstallEditorOperations/Type/EditorOperationsRuntime
 */

import type InstallEditorOperationsDependencies from "./InstallEditorOperationsDependencies.js";

/** Per-install runtime state and dependency ports shared by the editor-operations leaves. */
export default interface EditorOperationsRuntime {
	/** Installer dependencies supplied by the Sky bridge installer. */
	Dependencies: InstallEditorOperationsDependencies;

	/** Whether the active-editor/selection/scroll/options forwarder is attached. */
	CodeEditorEventsAttached: boolean;

	/** Whether the model-content forwarder is attached. */
	ModelContentAttached: boolean;

	/** Whether the save forwarder is attached. */
	SaveAttached: boolean;

	/** Whether the diff-information forwarder is attached. */
	DiffAttached: boolean;

	/** Whether the visible-editor snapshot forwarder is attached. */
	VisibleEditorsAttached: boolean;

	/** Whether the tab/group snapshot forwarder is attached. */
	TabsAttached: boolean;

	/** Whether the `Editor.onDidCloseEditor` inset-close forwarder is attached. */
	InsetEditorCloseAttached: boolean;

	/** Whether the `EditorGroups.onDidCloseEditor` inset-close forwarder is attached. */
	InsetGroupCloseAttached: boolean;

	/** Whether the data-channel and link-presentation relays are attached. */
	DataChannelAttached: boolean;

	/** Per-handle editor inset mirror. */
	InsetRecords: Map<string, any>;
}
