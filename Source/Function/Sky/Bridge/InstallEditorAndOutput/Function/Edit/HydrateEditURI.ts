/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Edit/HydrateEditURI.ts: builds a real workbench URI from a URI string, URI instance or serialized URI components.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Edit/HydrateEditURI
 */

/** Builds a real workbench URI from a URI string, URI instance or serialized URI components. */
const HydrateEditURI = (URI: any, Raw: any): any => {
	if (!Raw) return null;

	if (typeof Raw === "string") {
		const Text = Raw.trim();

		if (!Text) return null;

		if (
			!/^[a-zA-Z]:[\\/]/.test(Text) &&
			/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(Text)
		) {
			if (typeof URI?.parse === "function") {
				try {
					const Parsed = URI.parse(Text);

					if (Parsed) return Parsed;
				} catch {
					/* fall through to URI.file */
				}
			}
		}

		if (typeof URI?.file === "function") {
			try {
				return URI.file(Text);
			} catch {
				/* unparseable path */
			}
		}

		return null;
	}

	if (typeof Raw !== "object") return null;

	if (typeof URI === "function" && Raw instanceof URI) return Raw;

	const SchemeValue = Raw.scheme ?? Raw._scheme;

	const PathValue = Raw.path ?? Raw._path;

	const FileSystemPath =
		typeof Raw.fsPath === "string" ? Raw.fsPath : undefined;

	if (
		typeof SchemeValue !== "string" &&
		typeof PathValue !== "string"
	) {
		if (FileSystemPath) {
			if (typeof URI?.file === "function") {
				try {
					return URI.file(FileSystemPath);
				} catch {
					/* unparseable path */
				}
			}

			return null;
		}

		if (Raw.uri && typeof Raw.uri === "object" && Raw.uri !== Raw) {
			const Inner = HydrateEditURI(URI, Raw.uri);

			if (Inner) return Inner;
		}

		if (
			typeof Raw.toString === "function" &&
			Raw.toString !== Object.prototype.toString
		) {
			const Text = Raw.toString();

			if (
				typeof Text === "string" &&
				Text &&
				Text !== "[object Object]"
			) {
				return HydrateEditURI(URI, Text);
			}
		}

		return null;
	}

	const Components = {
		authority: Raw.authority ?? Raw._authority ?? "",

		fragment: Raw.fragment ?? Raw._fragment ?? "",

		path:
			typeof PathValue === "string" && PathValue
				? PathValue
				: FileSystemPath
					? FileSystemPath.startsWith("/")
						? FileSystemPath.replace(/\\/g, "/")
						: `/${FileSystemPath.replace(/\\/g, "/")}`
					: "",

		query: Raw.query ?? Raw._query ?? "",

		scheme:
			typeof SchemeValue === "string" && SchemeValue
				? SchemeValue
				: "file",
	};

	try {
		if (typeof URI?.revive === "function") {
			const Revived = URI.revive(Components);

			if (Revived) return Revived;
		}
	} catch {
		/* fall through to URI.from */
	}

	try {
		if (typeof URI?.from === "function") {
			const Built = URI.from(Components);

			if (Built) return Built;
		}
	} catch {
		/* unparseable URI */
	}

	return null;
};

export default HydrateEditURI;
