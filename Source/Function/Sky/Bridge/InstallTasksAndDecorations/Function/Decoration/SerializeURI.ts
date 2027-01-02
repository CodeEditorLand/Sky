/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Function/Decoration/SerializeURI.ts: serializes a workbench URI-like value into the `decorations.provide` request shape.
 *
 * @module Bridge/InstallTasksAndDecorations/Function/Decoration/SerializeURI
 */

/** Serialize one workbench URI-like value into the Cocoon request shape. */
const SerializeURI = (URI: any): any => {
	if (!URI) return undefined;

	if (typeof URI === "string") return URI;

	try {
		const JSON =
			typeof URI.toJSON === "function" ? URI.toJSON() : undefined;

		if (
			JSON &&
			JSON !== URI &&
			typeof JSON.scheme === "string" &&
			typeof JSON.path === "string"
		) {
			return {
				authority: JSON.authority ?? "",

				fragment: JSON.fragment ?? "",

				path: JSON.path,

				query: JSON.query ?? "",

				scheme: JSON.scheme,
			};
		}
	} catch {}

	if (typeof URI === "object") {
		return {
			authority: URI.authority ?? "",

			fragment: URI.fragment ?? "",

			path: URI.path ?? "",

			query: URI.query ?? "",

			scheme: URI.scheme ?? "file",
		};
	}

	return URI;
};

export default SerializeURI;
