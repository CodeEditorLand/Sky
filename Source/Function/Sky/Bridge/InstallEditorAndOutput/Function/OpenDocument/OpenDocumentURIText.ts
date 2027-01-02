/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/OpenDocument/OpenDocumentURIText.ts: renders a URI-shaped value (string, URI components or `{ uri }` wrapper) as text.
 *
 * @module Bridge/InstallEditorAndOutput/Function/OpenDocument/OpenDocumentURIText
 */

/** Renders a URI-shaped value (string, URI components or `{ uri }` wrapper) as text. */
const OpenDocumentURIText = (Value: any): string => {
	if (Value === null || Value === undefined) return "";

	if (typeof Value === "string") return Value;

	if (typeof Value !== "object") return "";

	for (const Key of ["external", "value", "href", "_formatted"]) {
		const Candidate = Value[Key];

		if (typeof Candidate === "string" && Candidate.length > 0) {
			return Candidate;
		}
	}

	if (Value.uri !== undefined && Value.uri !== null) {
		const Inner = OpenDocumentURIText(Value.uri);

		if (Inner) return Inner;
	}

	const Scheme = Value.scheme ?? Value._scheme ?? "";

	if (typeof Scheme !== "string" || !Scheme) return "";

	const Authority = Value.authority ?? Value._authority ?? "";

	const Path = Value.path ?? Value._path ?? "";

	const Query = Value.query ?? Value._query ?? "";

	const Fragment = Value.fragment ?? Value._fragment ?? "";

	let Text = `${Scheme}:`;

	if (Authority) Text += `//${Authority}`;

	if (Path) {
		if (Authority && !Path.startsWith("/")) Text += "/";

		Text += Path;
	}

	if (Query) Text += `?${Query}`;

	if (Fragment) Text += `#${Fragment}`;

	return Text;
};

export default OpenDocumentURIText;
