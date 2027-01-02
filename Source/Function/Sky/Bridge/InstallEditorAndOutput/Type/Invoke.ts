/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Type/Invoke.ts: invokes a Mountain IPC command.
 *
 * @module Bridge/InstallEditorAndOutput/Type/Invoke
 */

/** Invokes a Mountain IPC command. */
type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

export type { Invoke as default };
