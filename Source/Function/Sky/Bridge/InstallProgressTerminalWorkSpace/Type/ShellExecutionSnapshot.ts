/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Type/ShellExecutionSnapshot.ts: most recent command line and cwd captured for a terminal execution.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Type/ShellExecutionSnapshot
 */

/** Most recent command line and cwd captured via OSC 633 `E` / `P`, until the next `D` event. */
export default interface ShellExecutionSnapshot {
	/** Command line captured from OSC 633 `E` (or empty when unknown). */
	commandLine: string;

	/** Working directory captured from OSC 633 `P` (or empty when unknown). */
	cwd: string;
}
