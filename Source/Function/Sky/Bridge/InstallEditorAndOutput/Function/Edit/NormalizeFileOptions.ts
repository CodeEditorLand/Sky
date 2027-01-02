/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Edit/NormalizeFileOptions.ts: keeps the upstream `WorkspaceFileEditOptions` keys from an incoming options object.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Edit/NormalizeFileOptions
 */

/** Keeps the upstream `WorkspaceFileEditOptions` keys from an incoming options object. */
export default (Raw: any): Record<string, unknown> => {
	const Options: Record<string, unknown> = {};

	if (!Raw || typeof Raw !== "object") return Options;

	for (const Key of [
		"overwrite",

		"ignoreIfNotExists",

		"ignoreIfExists",

		"recursive",

		"copy",

		"folder",

		"skipTrashBin",

		"maxSize",
	]) {
		if (Raw[Key] !== undefined) Options[Key] = Raw[Key];
	}

	return Options;
};
