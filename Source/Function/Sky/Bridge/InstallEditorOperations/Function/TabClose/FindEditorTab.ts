/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/TabClose/FindEditorTab.ts: finds the workbench tab addressed by a stable id or payload hint.
 *
 * @module Bridge/InstallEditorOperations/Function/TabClose/FindEditorTab
 */

import ComputeTabID from "./ComputeTabID.js";
import EditorResourceString from "./EditorResourceString.js";
import FindEditorGroup from "./FindEditorGroup.js";
import ListEditorGroups from "./ListEditorGroups.js";

/** Finds the workbench tab addressed by a stable id or payload hint. */
export default (
	EditorGroups: any,

	TabID: string,

	Hint: any,
): { Group: any; Editor: any } | null => {
	const Groups = ListEditorGroups(EditorGroups);

	// 1. Recompute the stable id exactly as `FlushTabsNow` builds it.
	for (let Index = 0; Index < Groups.length; Index += 1) {
		const Group = Groups[Index];

		const Editors = Array.isArray(Group?.editors) ? Group.editors : [];

		for (const Editor of Editors) {
			if (ComputeTabID(Group, Index, Editor) === TabID) {
				return { Editor, Group };
			}
		}
	}

	// 2. Fall back to the payload's group/index and URI.
	const Found = Hint ? FindEditorGroup(EditorGroups, Hint.groupId) : null;

	if (Found) {
		const Editors = Array.isArray(Found.Group?.editors)
			? Found.Group.editors
			: [];

		const Index = typeof Hint?.index === "number" ? Hint.index : -1;

		const ByIndex =
			Index >= 0 && Index < Editors.length
				? Editors[Index]
				: undefined;

		if (
			ByIndex &&
			(!Hint?.uri || EditorResourceString(ByIndex) === Hint.uri)
		) {
			return { Editor: ByIndex, Group: Found.Group };
		}

		if (Hint?.uri) {
			for (const Editor of Editors) {
				if (EditorResourceString(Editor) === Hint.uri) {
					return { Editor, Group: Found.Group };
				}
			}
		}
	}

	// 3. URI-only match across groups (last resort).
	if (Hint?.uri) {
		for (const Group of Groups) {
			const Editors = Array.isArray(Group?.editors)
				? Group.editors
				: [];

			for (const Editor of Editors) {
				if (EditorResourceString(Editor) === Hint.uri) {
					return { Editor, Group };
				}
			}
		}
	}

	return null;
};
