/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/TabInput/DescribeTabInput.ts: maps a workbench editor input to the vanilla `AnyInputDto` tab input shape.
 *
 * @module Bridge/InstallEditorOperations/Function/TabInput/DescribeTabInput
 */

import NotebookInputTypeIDs from "../../Value/NotebookInputTypeIDs.js";
import TabInputKind from "../../Value/TabInputKind.js";
import TextInputTypeIDs from "../../Value/TextInputTypeIDs.js";
import ReadInputResourceText from "./ReadInputResourceText.js";
import ReadInputTypeID from "./ReadInputTypeID.js";
import ReadInputURIText from "./ReadInputURIText.js";

/**
 * Maps a workbench editor input to the vanilla `AnyInputDto` shape expected by
 * the compiled `extHostEditorTabs` (`IEditorTabDto.input`), mirroring
 * `mainThreadEditorTabs._editorInputToDto` in the same order:
 * merge -> text -> side-by-side -> notebook -> custom editor ->
 * custom-editor-compatible -> webview -> terminal -> diff -> interactive ->
 * chat -> multi-diff. Only inputs outside every known kind become
 * `UnknownInput` (`kind: 0`).
 */
export default (Editor: any, FallbackURI: string): any => {
	try {
		const TypeID = ReadInputTypeID(Editor);

		const Resource = ReadInputResourceText(Editor) || FallbackURI;

		if (TypeID === "mergeEditor.Input") {
			const Base = ReadInputURIText(Editor?.base);

			const Input1 = ReadInputURIText(Editor?.input1?.uri);

			const Input2 = ReadInputURIText(Editor?.input2?.uri);

			const Result =
				ReadInputURIText(Editor?.resource ?? Editor?.result) ||
				Resource;

			return Base && Input1 && Input2 && Result
				? {
						base: Base,

						input1: Input1,

						input2: Input2,

						kind: TabInputKind.TextMerge,

						result: Result,
					}
				: { kind: TabInputKind.Unknown };
		}

		if (TextInputTypeIDs.includes(TypeID)) {
			return Resource
				? { kind: TabInputKind.TextInput, uri: Resource }
				: { kind: TabInputKind.Unknown };
		}

		if (TypeID === "workbench.editorinputs.sidebysideEditorInput") {
			const Primary = Editor?.primary;

			const Secondary = Editor?.secondary;

			const PrimaryURI = ReadInputResourceText(Primary);

			const SecondaryURI = ReadInputResourceText(Secondary);

			return TextInputTypeIDs.includes(ReadInputTypeID(Primary)) &&
				TextInputTypeIDs.includes(ReadInputTypeID(Secondary)) &&
				PrimaryURI &&
				PrimaryURI === SecondaryURI
				? { kind: TabInputKind.TextInput, uri: PrimaryURI }
				: { kind: TabInputKind.Unknown };
		}

		if (NotebookInputTypeIDs.includes(TypeID)) {
			return Resource
				? {
						kind: TabInputKind.NotebookInput,

						notebookType: String(Editor?.viewType ?? ""),

						uri: Resource,
					}
				: { kind: TabInputKind.Unknown };
		}

		if (TypeID === "workbench.editors.webviewEditor") {
			return Resource
				? {
						kind: TabInputKind.CustomEditor,

						uri: Resource,

						viewType: String(Editor?.viewType ?? ""),
					}
				: { kind: TabInputKind.Unknown };
		}

		if (
			typeof Editor?.customEditorViewType === "string" &&
			Resource.length > 0
		) {
			return {
				kind: TabInputKind.CustomEditor,

				uri: Resource,

				viewType: Editor.customEditorViewType,
			};
		}

		if (TypeID === "workbench.editors.webviewInput") {
			return {
				kind: TabInputKind.WebviewEditor,

				viewType: String(Editor?.viewType ?? ""),
			};
		}

		if (TypeID === "workbench.editors.terminal") {
			return { kind: TabInputKind.TerminalEditor };
		}

		if (TypeID === "workbench.input.diffNotebookInput") {
			const Original = ReadInputResourceText(Editor?.original);

			const Modified = ReadInputResourceText(Editor?.modified);

			return Original && Modified
				? {
						kind: TabInputKind.NotebookDiff,

						modified: Modified,

						notebookType: String(Editor?.viewType ?? ""),

						original: Original,
					}
				: { kind: TabInputKind.Unknown };
		}

		if (TypeID === "workbench.editors.diffEditorInput") {
			const Original = Editor?.original;

			const Modified = Editor?.modified;

			if (
				TextInputTypeIDs.includes(ReadInputTypeID(Original)) &&
				TextInputTypeIDs.includes(ReadInputTypeID(Modified))
			) {
				const OriginalURI = ReadInputResourceText(Original);

				const ModifiedURI = ReadInputResourceText(Modified);

				if (OriginalURI && ModifiedURI) {
					return {
						kind: TabInputKind.TextDiff,

						modified: ModifiedURI,

						original: OriginalURI,
					};
				}
			}

			if (
				NotebookInputTypeIDs.includes(ReadInputTypeID(Original)) &&
				NotebookInputTypeIDs.includes(ReadInputTypeID(Modified))
			) {
				const OriginalURI = ReadInputResourceText(Original);

				const ModifiedURI = ReadInputResourceText(Modified);

				if (OriginalURI && ModifiedURI) {
					return {
						kind: TabInputKind.NotebookDiff,

						modified: ModifiedURI,

						notebookType: String(Original?.viewType ?? ""),

						original: OriginalURI,
					};
				}
			}

			return { kind: TabInputKind.Unknown };
		}

		if (TypeID === "workbench.input.interactive") {
			const InputBoxURI = ReadInputURIText(Editor?.inputResource);

			return Resource && InputBoxURI
				? {
						inputBoxUri: InputBoxURI,

						kind: TabInputKind.InteractiveEditor,

						uri: Resource,
					}
				: { kind: TabInputKind.Unknown };
		}

		if (TypeID === "workbench.input.chatSession") {
			return { kind: TabInputKind.ChatEditor };
		}

		if (TypeID === "workbench.input.multiDiffEditor") {
			let Items: any[] = [];

			let Resources: any;

			try {
				Resources = Editor?.resources?.get?.();
			} catch {
				Resources = undefined;
			}

			if (!Array.isArray(Resources)) Resources = Editor?.initialResources;

			if (Array.isArray(Resources)) Items = Resources;

			return {
				diffEditors: Items.map((Item: any) => {
					const Original = ReadInputURIText(Item?.originalUri);

					const Modified = ReadInputURIText(Item?.modifiedUri);

					return Original && Modified
						? {
								kind: TabInputKind.TextDiff,

								modified: Modified,

								original: Original,
							}
						: undefined;
				}).filter(Boolean),

				kind: TabInputKind.MultiDiffEditor,
			};
		}

		return { kind: TabInputKind.Unknown };
	} catch {
		return { kind: TabInputKind.Unknown };
	}
};
