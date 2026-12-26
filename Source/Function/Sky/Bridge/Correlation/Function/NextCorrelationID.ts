/**
 * # Sky/Source/Function/Sky/Bridge/Correlation/Function/NextCorrelationID.ts: mints monotonic, per-document-salted correlation ids.
 *
 * @module Bridge/Correlation/Function/NextCorrelationID
 */

/** Prefix on every id this tier mints. */
const ID_PREFIX = "sky";

/** Per-document request counter. */
let _Counter = 0;

/**
 * Per-document salt. A reload resets the counter, and a stale cancel from the
 * previous document could otherwise name a fresh request's id.
 */
const _Salt = ((): string => {
	try {
		const Bytes = new Uint8Array(4);

		crypto.getRandomValues(Bytes);

		return Array.from(Bytes, (B) => B.toString(16).padStart(2, "0")).join(
			"",
		);
	} catch {
		return Math.random().toString(16).slice(2, 10);
	}
})();

/**
 * Mint the next correlation id: monotonic within the document, salted per
 * document. A counter - not a UUID - because Mountain's registry is a set
 * keyed by this string and a monotonic id makes a log line readable.
 */
export default (): string => {

	_Counter += 1;

	return `${ID_PREFIX}-${_Salt}-${_Counter}`;
};
