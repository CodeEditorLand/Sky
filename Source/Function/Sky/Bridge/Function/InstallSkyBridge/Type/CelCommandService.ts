/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/CelCommandService.ts: subset of `ICommandService` the bridge calls.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/CelCommandService
 */

/** The subset of `ICommandService` the bridge calls. */
export default interface CelCommandService {
	/** Execute command `<id>` with `<args>`. */
	executeCommand<T = unknown>(id: string, ...args: unknown[]): Promise<T>;
}
