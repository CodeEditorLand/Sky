/**
 * # Sky/Test/LspHoverFix/Function/FileURI.ts: builds the renderer URI-components shape for relayed document deltas.
 *
 * @module Test/LspHoverFix/Function/FileURI
 */

/** Build the renderer URI-components object for a relayed document delta. */
export default (Path: string): any => ({
	authority: "",
	fragment: "",
	path: Path,
	query: "",
	scheme: "file",
});
