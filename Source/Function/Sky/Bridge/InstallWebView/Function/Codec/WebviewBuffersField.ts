/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Codec/WebviewBuffersField.ts: picks the first non-empty buffer list from the payload buffer aliases.
 *
 * @module Bridge/InstallWebView/Function/Codec/WebviewBuffersField
 */

/**
 * Picks the first non-empty buffer list from the payload's `buffers`,
 * `buffer`, `transfer` and `arrayBuffers` aliases; an explicit empty list is
 * kept when every alias is empty so "no binary" stays empty.
 */
export default (Payload: any): unknown => {
	const Candidates = [
		Payload?.buffers,

		Payload?.buffer,

		Payload?.transfer,

		Payload?.arrayBuffers,
	];

	let FirstDefined: unknown;

	for (const Candidate of Candidates) {
		if (Candidate === undefined || Candidate === null) continue;

		if (FirstDefined === undefined) FirstDefined = Candidate;

		if (Array.isArray(Candidate) && Candidate.length === 0) continue;

		return Candidate;
	}

	return FirstDefined;
};
