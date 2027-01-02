/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Type/WorkspaceOperation.ts: one ordered text batch or file operation parsed from a workspace edit.
 *
 * @module Bridge/InstallEditorAndOutput/Type/WorkspaceOperation
 */

import type TextEntry from "./TextEntry.js";

/** One ordered text batch or file operation parsed from a workspace edit. */
type WorkspaceOperation =
	| { kind: "text"; entries: TextEntry[] }
	| { kind: "file"; op: any };

export type { WorkspaceOperation as default };
