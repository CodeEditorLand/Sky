/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/TabClose/HandleEditorTabClose.ts: handles `sky://editor/tab-close`: closes the requested tabs through the workbench editor groups.
 *
 * @module Bridge/InstallEditorOperations/Function/TabClose/HandleEditorTabClose
 */

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

import FindEditorTab from "./FindEditorTab.js";
import RequestCloseEditors from "./RequestCloseEditors.js";
import ResolveEditorGroups from "./ResolveEditorGroups.js";

export default (Runtime: EditorOperationsRuntime, Payload: any): void => {
	try {
		const EditorGroups = ResolveEditorGroups(Runtime);

		if (!EditorGroups) return;

		const TabIDs: string[] = Array.isArray(Payload?.tabIDs)
			? Payload.tabIDs.map((ID: any) => String(ID ?? ""))
			: [];

		const Hints: any[] = Array.isArray(Payload?.tabs)
			? Payload.tabs
			: [];

		const HintByID = new Map<string, any>();

		for (const Hint of Hints) {
			if (Hint?.id !== undefined && Hint?.id !== null) {
				HintByID.set(String(Hint.id), Hint);
			}
		}

		const Requested = TabIDs.length ? TabIDs : [...HintByID.keys()];

		const PreserveFocus = Payload?.preserveFocus === true;

		// Group the resolved editors per group so one `closeEditors` call
		// closes every requested tab of that group.
		const PerGroup = new Map<any, any[]>();

		const Seen = new Set<string>();

		for (const ID of Requested) {
			if (!ID || Seen.has(ID)) continue;

			Seen.add(ID);

			const Found = FindEditorTab(
				EditorGroups,

				ID,

				HintByID.get(ID) ?? null,
			);

			if (!Found) continue;

			const Existing = PerGroup.get(Found.Group);

			if (Existing) {
				if (!Existing.includes(Found.Editor)) {
					Existing.push(Found.Editor);
				}
			} else {
				PerGroup.set(Found.Group, [Found.Editor]);
			}
		}

		for (const [Group, Editors] of PerGroup) {
			RequestCloseEditors(Runtime, Group, Editors, PreserveFocus);
		}
	} catch {
		/* best-effort: the snapshot keeps the mirror coherent */
	}
};
