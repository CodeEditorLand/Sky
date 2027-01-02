/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/CreateEditorAndOutputRuntime.ts: creates the per-install dependency ports shared by the editor/output bridge leaves.
 *
 * @module Bridge/InstallEditorAndOutput/Function/CreateEditorAndOutputRuntime
 */

import type EditorAndOutputRuntime from "../Type/EditorAndOutputRuntime.js";

import type InstallEditorAndOutputDependencies from "../Type/InstallEditorAndOutputDependencies.js";

/** Creates the per-install dependency ports shared by the editor/output bridge leaves. */
export default (
	Dependencies: InstallEditorAndOutputDependencies,
): EditorAndOutputRuntime => ({
	Dependencies,
});
