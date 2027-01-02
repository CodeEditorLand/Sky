/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Type/ExecResult.ts: execution result seen by the bridge.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Type/ExecResult
 */

/** Result of `executeCommand` as seen here: only an optional `catch` is used. */
type ExecResult = { catch?: (handler: () => unknown) => unknown };

export type { ExecResult as default };
