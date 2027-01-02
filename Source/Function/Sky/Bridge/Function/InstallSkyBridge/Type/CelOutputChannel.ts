/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/CelOutputChannel.ts: subset of `IOutputChannel` the bridge writes to.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/CelOutputChannel
 */

/** The subset of `IOutputChannel` the bridge writes to. */
export default interface CelOutputChannel {
	/** Append text to the channel. */
	append?(text: string): void;

	/** Clear the channel. */
	clear?(): void;

	/** Replace the channel content. */
	replace?(text: string): void;

	/** Dispose the channel. */
	dispose?(): void;
}
