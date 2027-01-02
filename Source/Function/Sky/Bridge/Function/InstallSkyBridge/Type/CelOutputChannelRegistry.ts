/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/CelOutputChannelRegistry.ts: subset of `IOutputChannelRegistry` the bridge writes to.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/CelOutputChannelRegistry
 */

/** The subset of `IOutputChannelRegistry` the bridge writes to. */
export default interface CelOutputChannelRegistry {
	/** Register a channel descriptor; the output service then creates the channel. */
	registerChannel?(descriptor: CelOutputChannelDescriptor): void;

	/** Look up a registered descriptor. */
	getChannel?(id: string): unknown;

	/** List registered descriptors. */
	getChannels?(): unknown[];

	/** Remove a registered channel. */
	removeChannel?(id: string): void;
}
