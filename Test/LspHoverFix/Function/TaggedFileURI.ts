/**
 * # Sky/Test/LspHoverFix/Function/TaggedFileURI.ts: builds the Mountain tagged `external` URI shape for relayed document deltas.
 *
 * @module Test/LspHoverFix/Function/TaggedFileURI
 */

/** Build the Mountain tagged `external` URI object for a relayed document delta. */
export default (Path: string): any => ({
	$mid: 1,
	external: Path,
});
