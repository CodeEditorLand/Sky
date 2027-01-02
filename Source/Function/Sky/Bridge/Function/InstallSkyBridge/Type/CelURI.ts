/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/CelURI.ts: subset of VS Code's `URI` class the bridge calls.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/CelURI
 */

/** The subset of VS Code's `URI` class the bridge calls. */
export default interface CelURI {
	/** URI scheme. */
	readonly scheme: string;

	/** URI authority. */
	readonly authority: string;

	/** URI path. */
	readonly path: string;

	/** URI query. */
	readonly query: string;

	/** URI fragment. */
	readonly fragment: string;

	/** Filesystem path form. */
	readonly fsPath: string;

	/** Return a copy with the given components replaced. */
	with(change: {
		scheme?: string;

		authority?: string;

		path?: string;

		query?: string;

		fragment?: string;
	}): CelURI;

	/** Render as a string. */
	toString(skipEncoding?: boolean): string;

	/** Serialize to a `URIComponents` value. */
	toJSON(): unknown;
}
