/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/CelCommandRegistry.ts: subset of `CommandsRegistry` the bridge calls.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/CelCommandRegistry
 */

/** The subset of `CommandsRegistry` the bridge calls. */
export default interface CelCommandRegistry {
	/** Register a command handler; the returned disposable unregisters it. */
	registerCommand(
		id: string,

		handler: (...args: unknown[]) => unknown,
	): { dispose(): void };
}
