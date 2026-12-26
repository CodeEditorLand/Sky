/**
 * # Sky/Source/Function/Sky/Bridge/Correlation/Class/CancelledError.ts: the typed rejection a cancelled request produces.
 *
 * @module Bridge/Correlation/Class/CancelledError
 */

/** The typed rejection a cancelled request produces. */
export default class CancelledError extends Error {

	/** The correlation id of the cancelled request. */
	readonly CorrelationID: string;

	/** Why the request was cancelled (`aborted`, `cancelled`, `timeout`). */
	readonly Reason: string;

	constructor(CorrelationID: string, Reason: string) {
		super(`IPC request ${CorrelationID} cancelled (${Reason})`);

		this.name = "CancelledError";

		this.CorrelationID = CorrelationID;

		this.Reason = Reason;
	}
}
