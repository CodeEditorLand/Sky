/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Workspace/ResolveSaveResource.ts: hydrates a save/saveAs URI argument into the workbench URI.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Workspace/ResolveSaveResource
 */

// Hydrates a save/saveAs URI argument into the workbench's own `URI`.
// `ITextFileService.save`/`saveAs` key their model maps by
// scheme/authority/path, so a string or a look-alike `{ toString }` object
// never matches the open editor.
export default (Raw: any, URI: any): any => {
	if (Raw === null || Raw === undefined || !URI) return undefined;

	try {
		if (typeof Raw === "string") {
			if (typeof URI.parse === "function") {
				return !/^[a-zA-Z]:[\\/]/.test(Raw) &&
					/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(Raw)
					? URI.parse(Raw)
					: (URI.file?.(Raw) ?? URI.parse(Raw));
			}

			return undefined;
		}

		if (typeof URI.revive === "function") {
			const Revived = URI.revive(Raw);

			if (Revived) return Revived;
		}
	} catch {
		/* fall through to URI.from */
	}

	try {
		if (typeof Raw === "object" && typeof URI.from === "function") {
			return URI.from({
				authority: Raw.authority ?? Raw._authority ?? "",

				fragment: Raw.fragment ?? Raw._fragment ?? "",

				path: Raw.path ?? Raw._path ?? "",

				query: Raw.query ?? Raw._query ?? "",

				scheme: Raw.scheme ?? Raw._scheme ?? "file",
			});
		}
	} catch {
		/* unparseable URI */
	}

	return undefined;
};
