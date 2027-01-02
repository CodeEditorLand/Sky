/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Value/TabInputKind.ts: vanilla `TabInputKind` numeric values for the tab input DTO.
 *
 * @module Bridge/InstallEditorOperations/Value/TabInputKind
 */

/**
 * Vanilla `TabInputKind` numeric values (compiled
 * `vs/workbench/api/common/extHost.protocol.js`): `UnknownInput` 0,
 * `TextInput` 1, `TextDiffInput` 2, `TextMergeInput` 3, `NotebookInput` 4,
 * `NotebookDiffInput` 5, `CustomEditorInput` 6, `WebviewEditorInput` 7,
 * `TerminalEditorInput` 8, `InteractiveEditorInput` 9, `ChatEditorInput` 10,
 * `MultiDiffEditorInput` 11.
 */
const TabInputKind = {
	ChatEditor: 10,

	CustomEditor: 6,

	InteractiveEditor: 9,

	MultiDiffEditor: 11,

	NotebookDiff: 5,

	NotebookInput: 4,

	TerminalEditor: 8,

	TextDiff: 2,

	TextInput: 1,

	TextMerge: 3,

	Unknown: 0,

	WebviewEditor: 7,
} as const;

export default TabInputKind;
