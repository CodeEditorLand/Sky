/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Type/TextEntry.ts: one grouped text-edit batch entry inside a workspace edit.
 *
 * @module Bridge/InstallEditorAndOutput/Type/TextEntry
 */

/** One grouped text-edit batch entry inside a workspace edit. */
type TextEntry = {
	resource: unknown;

	edits: unknown[];

	metadata?: unknown;

	versionId?: number;
};

export type { TextEntry as default };
