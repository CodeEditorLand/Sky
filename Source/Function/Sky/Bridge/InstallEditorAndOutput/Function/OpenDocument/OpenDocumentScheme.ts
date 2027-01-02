/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/OpenDocument/OpenDocumentScheme.ts: returns the lowercase scheme of a URI string (text before the first `:`).
 *
 * @module Bridge/InstallEditorAndOutput/Function/OpenDocument/OpenDocumentScheme
 */

/** Lowercase scheme of a URI string (text before the first `:`). */
export default (URI: string): string =>
	(URI.split(":", 1)[0] ?? "").trim().toLowerCase();
