/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/TabClose/RequestCloseGroup.ts: requests closing every editor of one group and removing the empty group.
 *
 * @module Bridge/InstallEditorOperations/Function/TabClose/RequestCloseGroup
 */

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

import RequestCloseEditors from "./RequestCloseEditors.js";

/** Requests closing every editor of one group and removing the empty group. */
export default (
	Runtime: EditorOperationsRuntime,

	EditorGroups: any,

	Group: any,

	PreserveFocus: boolean,
): void => {
	if (!Group) return;

	/** Drops the group when it is empty and still present. */
	const RemoveIfEmpty = (): void => {
		try {
			const Count =
				typeof Group.count === "number"
					? Group.count
					: Array.isArray(Group.editors)
						? Group.editors.length
						: -1;

			if (Count !== 0) return;

			const Still =
				typeof EditorGroups?.getGroup === "function"
					? EditorGroups.getGroup(Group.id)
					: Group;

			if (Still && typeof EditorGroups?.removeGroup === "function") {
				EditorGroups.removeGroup(Group);
			}
		} catch {
			/* group already gone or not removable (last root group) */
		}
	};

	try {
		if (typeof Group.closeAllEditors === "function") {
			void Promise.resolve(Group.closeAllEditors())
				.then(RemoveIfEmpty)
				.catch(() => {});

			return;
		}
	} catch {
		/* fall through */
	}

	const Editors = Array.isArray(Group.editors) ? [...Group.editors] : [];

	if (!Editors.length) {
		RemoveIfEmpty();

		return;
	}

	const Closed = RequestCloseEditors(Runtime, Group, Editors, PreserveFocus);

	if (Closed) void Closed.then(RemoveIfEmpty);
};
