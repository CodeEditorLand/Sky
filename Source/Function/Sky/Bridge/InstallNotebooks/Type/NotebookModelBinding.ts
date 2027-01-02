/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Type/NotebookModelBinding.ts: one bound workbench notebook model and its listener state
 *
 * @module Bridge/InstallNotebooks/Type/NotebookModelBinding
 */

/** One bound workbench notebook model and its listener state. */
export default interface NotebookModelBinding {
	model: any;

	uri: any;

	payload: unknown;

	key: string;

	lastVersionId: number;

	needsCatchUp: boolean;

	phase: "Opened" | "Edited" | "ChangedNotified";

	dispose: () => void;
}

