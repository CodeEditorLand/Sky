/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Type/EditorAndOutputRuntime.ts: per-install dependency ports shared by the editor/output bridge leaves.
 *
 * @module Bridge/InstallEditorAndOutput/Type/EditorAndOutputRuntime
 */

import type InstallEditorAndOutputDependencies from "./InstallEditorAndOutputDependencies.js";

/** Per-install dependency ports shared by the editor/output bridge leaves. */
export default interface EditorAndOutputRuntime {
	/** Installer dependencies supplied by the Sky bridge installer. */
	Dependencies: InstallEditorAndOutputDependencies;
}
