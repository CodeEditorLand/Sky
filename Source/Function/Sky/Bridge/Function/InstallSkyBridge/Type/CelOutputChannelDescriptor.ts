/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/CelOutputChannelDescriptor.ts: one descriptor accepted by `IOutputChannelRegistry.registerChannel`.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/CelOutputChannelDescriptor
 */

/** One descriptor accepted by `IOutputChannelRegistry.registerChannel`. */
export default interface CelOutputChannelDescriptor {
	/** Channel id. */
	id: string;

	/** Display label. */
	label: string;

	/** Whether this is a log channel. */
	log: boolean;
}
