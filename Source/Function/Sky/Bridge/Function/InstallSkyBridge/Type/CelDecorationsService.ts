/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/CelDecorationsService.ts: subset of `IDecorationsService` the bridge probes.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/CelDecorationsService
 */

/** The subset of `IDecorationsService` the bridge probes. */
export default interface CelDecorationsService {
	/** Register a resource decoration provider. */
	registerDecorationsProvider?(provider: unknown): { dispose(): void };

	/** Return the decoration for `<uri>`. */
	getDecoration?(uri: unknown): unknown;
}
