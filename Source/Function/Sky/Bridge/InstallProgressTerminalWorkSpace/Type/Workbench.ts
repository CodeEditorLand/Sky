/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Type/Workbench.ts: minimal workbench shape needed to run a command by id.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Type/Workbench
 */

/** Minimal workbench shape needed to run a command by id. */
export default interface Workbench {
	/** Command service; `executeCommand` is the only method used. */
	commands: { executeCommand: (id: string, ...args: unknown[]) => unknown };
}
