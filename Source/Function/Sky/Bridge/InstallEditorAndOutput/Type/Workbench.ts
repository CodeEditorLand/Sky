/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Type/Workbench.ts: workbench surface used by the editor bridge.
 *
 * @module Bridge/InstallEditorAndOutput/Type/Workbench
 */

/** Workbench surface used by the editor bridge. */
export default interface Workbench {
	/** Workbench command service. */
	commands: { executeCommand: (id: string, ...args: unknown[]) => any };

	/** Environment service exposing `openUri`. */
	env: { openUri(target: unknown): Promise<boolean> };
}
