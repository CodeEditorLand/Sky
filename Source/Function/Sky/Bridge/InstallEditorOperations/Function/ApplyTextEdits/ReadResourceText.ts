/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/ApplyTextEdits/ReadResourceText.ts: renders a URI string, URI instance or serialized URI components as text.
 *
 * @module Bridge/InstallEditorOperations/Function/ApplyTextEdits/ReadResourceText
 */

/** Text form of a URI string, URI instance or serialized components. */
export default (Raw: any): string => {
	if (!Raw) return "";

	if (typeof Raw === "string") return Raw;

	if (typeof Raw === "object") {
		const Scheme = Raw.scheme ?? Raw._scheme;

		const Path = Raw.path ?? Raw._path;

		if (
			typeof Scheme === "string" &&
			typeof Path === "string" &&
			Path
		) {
			const Authority = Raw.authority ?? Raw._authority ?? "";

			const Query = Raw.query ?? Raw._query ?? "";

			const Fragment = Raw.fragment ?? Raw._fragment ?? "";

			return `${Scheme}://${Authority}${Path}${
				Query ? `?${Query}` : ""
			}${Fragment ? `#${Fragment}` : ""}`;
		}

		if (
			typeof Raw.toString === "function" &&
			Raw.toString !== Object.prototype.toString
		) {
			const Text = Raw.toString();

			if (Text && Text !== "[object Object]") return Text;
		}
	}

	return "";
};
