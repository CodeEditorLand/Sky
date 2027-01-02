/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Workspace/NormalizeWorkspaceURI.ts: returns a workspace edit resource URI unchanged (hook kept for future URI normalization).
 *
 * @module Bridge/InstallEditorAndOutput/Function/Workspace/NormalizeWorkspaceURI
 */

/** Returns the URI unchanged; kept as a hook for future URI normalisation. */
export default (Raw: unknown): unknown => {
	if (!Raw) return Raw;

	if (typeof Raw === "string") return Raw;

	return Raw;
};
