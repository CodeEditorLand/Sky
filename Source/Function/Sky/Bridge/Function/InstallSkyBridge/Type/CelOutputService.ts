/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/CelOutputService.ts: subset of `IOutputService` the bridge reads.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/CelOutputService
 */

/** The subset of `IOutputService` the bridge reads. */
export default interface CelOutputService {
	/** Return the live channel for `<id>`, if registered. */
	getChannel?(id: string): CelOutputChannel | undefined;

	/** Show the output view on `<id>`. */
	showChannel?(id: string, preserveFocus?: boolean): Promise<void> | void;

	/** List known channel descriptors. */
	getChannelDescriptors?(): unknown[];
}
