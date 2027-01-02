/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/TabClose/FindEditorGroup.ts: finds a workbench group by id (string/number equal).
 *
 * @module Bridge/InstallEditorOperations/Function/TabClose/FindEditorGroup
 */

import ListEditorGroups from "./ListEditorGroups.js";

/** Finds a workbench group by id (string/number equal). */
export default (
	EditorGroups: any,

	GroupID: any,
): { Group: any; Index: number } | null => {
	const Groups = ListEditorGroups(EditorGroups);

	const Wanted = String(GroupID ?? "");

	for (let Index = 0; Index < Groups.length; Index += 1) {
		if (String(Groups[Index]?.id ?? Index) === Wanted) {
			return { Group: Groups[Index], Index };
		}
	}

	try {
		if (typeof EditorGroups?.getGroup === "function") {
			const Numeric = Number(Wanted);

			const Group = Number.isFinite(Numeric)
				? EditorGroups.getGroup(Numeric)
				: undefined;

			if (Group) {
				const Index = Groups.indexOf(Group);

				return { Group, Index: Index >= 0 ? Index : 0 };
			}
		}
	} catch {
		/* getGroup may reject an unknown identifier */
	}

	return null;
};
