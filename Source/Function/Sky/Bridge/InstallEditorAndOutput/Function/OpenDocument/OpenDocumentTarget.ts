/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/OpenDocument/OpenDocumentTarget.ts: lifts a `scheme:path` string into URI components so BuildOpenArg does not treat it as a plain file path.
 *
 * @module Bridge/InstallEditorAndOutput/Function/OpenDocument/OpenDocumentTarget
 */

/**
 * Lifts a `scheme:path` string (e.g. `untitled:Untitled-1`) into URI
 * components so `BuildOpenArg` does not treat it as a plain file path;
 * `://` strings and objects already carry their parts.
 */
export default (Value: any): any => {
	if (
		typeof Value !== "string" ||
		Value.includes("://") ||
		/^[a-zA-Z]:[\\/]/.test(Value)
	) {
		return Value;
	}

	const Match =
		/^([a-zA-Z][a-zA-Z0-9+.-]*):([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/.exec(
			Value,
		);

	if (!Match) return Value;

	return {
		authority: "",

		fragment: Match[4] ?? "",

		path: Match[2],

		query: Match[3] ?? "",

		scheme: Match[1],
	};
};
