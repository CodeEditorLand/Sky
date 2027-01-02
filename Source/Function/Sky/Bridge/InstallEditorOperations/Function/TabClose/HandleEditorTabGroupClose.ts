/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/TabClose/HandleEditorTabGroupClose.ts: handles `sky://editor/tab-group-close`: closes the requested tab groups and removes emptied groups.
 *
 * @module Bridge/InstallEditorOperations/Function/TabClose/HandleEditorTabGroupClose
 */

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";
import FindEditorGroup from "./FindEditorGroup.js";
import RequestCloseGroup from "./RequestCloseGroup.js";
import ResolveEditorGroups from "./ResolveEditorGroups.js";

export default (Runtime: EditorOperationsRuntime, Payload: any): void => {
	try {
		const EditorGroups = ResolveEditorGroups(Runtime);

		if (!EditorGroups) return;

		const GroupIDs: string[] = Array.isArray(Payload?.groupIDs)
			? Payload.groupIDs.map((ID: any) => String(ID ?? ""))
			: [];

		const Hints: any[] = Array.isArray(Payload?.groups)
			? Payload.groups
			: [];

		const HintByID = new Map<string, any>();

		for (const Hint of Hints) {
			if (Hint?.id !== undefined && Hint?.id !== null) {
				HintByID.set(String(Hint.id), Hint);
			}
		}

		const Requested = GroupIDs.length ? GroupIDs : [...HintByID.keys()];

		const PreserveFocus = Payload?.preserveFocus === true;

		const Seen = new Set<string>();

		for (const ID of Requested) {
			if (!ID || Seen.has(ID)) continue;

			Seen.add(ID);

			const Found = FindEditorGroup(EditorGroups, ID);

			if (!Found) continue;

			RequestCloseGroup(
				Runtime,
				EditorGroups,
				Found.Group,
				PreserveFocus,
			);
		}
	} catch {
		/* best-effort: the snapshot keeps the mirror coherent */
	}
};
