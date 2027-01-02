/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Value/TextInputTypeIDs.ts: workbench editor-input typeIds whose inputs are plain text resources.
 *
 * @module Bridge/InstallEditorOperations/Value/TextInputTypeIDs
 */

/**
 * Workbench editor-input `typeId`s whose inputs are plain text resources
 * (`AbstractTextResourceEditorInput` subclasses: file, resource, untitled and
 * perfview text editors; `MergeEditorInput` is handled before them).
 */
const TextInputTypeIDs = [
	"workbench.editors.files.fileEditorInput",

	"workbench.editors.resourceEditorInput",

	"workbench.editors.untitledEditorInput",

	"workbench.contrib.perfview",
];

export default TextInputTypeIDs;
