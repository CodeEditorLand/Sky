/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/TabClose/RegisterTabCloseHandlers.ts: registers the `sky://editor/tab-close` and `sky://editor/tab-group-close` extension-initiated close channels.
 *
 * @module Bridge/InstallEditorOperations/Function/TabClose/RegisterTabCloseHandlers
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

import HandleEditorTabClose from "./HandleEditorTabClose.js";
import HandleEditorTabGroupClose from "./HandleEditorTabGroupClose.js";

// ===== Extension-initiated tab/group close =====
//
// Contract:
// - `SkyEvent.EditorTabClose` (`sky://editor/tab-close`) payload
//   `{ preserveFocus, tabIDs, tabs: [{ id, groupId, index, uri }] }`. No
//   Mountain `MainThreadEditors` arm emits it: the generated MainThread
//   ownership gate refused every editor/tab/inset wire method and the stock
//   renderer owns the tab close flow, so the listener stays registered as the
//   inbound channel contract for any emitter on the wire. Each requested tab
//   is resolved against `__CEL_SERVICES__.EditorGroups`
//   (`IEditorGroupsService`) and closed through the workbench tab close
//   service: `group.closeEditors([editor], { preserveFocus })`, falling
//   back to `IEditorService.closeEditors`/`closeEditor` when the group has
//   no close service. Tab lookup recomputes Sky's stable id
//   `<groupId>~<editorId>-<typeId>-<uri>` (the id `FlushTabsNow` sends)
//   and falls back to the payload's `groupId`+`index` and full `uri`
//   equality.
// - `SkyEvent.EditorTabGroupClose` (`sky://editor/tab-group-close`) payload
//   `{ preserveFocus, groupIDs, groups: [{ id, index }] }`. No Mountain
//   `MainThreadEditors` `closeGroup` arm emits it (same refused MainThread
//   ownership gate). Each group is resolved by id (string/number equal) and
//   every tab is closed through `group.closeAllEditors()` (fallback
//   `group.closeEditors(group.editors, { preserveFocus })`); when the group
//   is empty afterwards and still present, `EditorGroups.removeGroup(group)`
//   drops it (the workbench keeps the last root group). `preserveFocus`
//   only reaches the tab-close fallback because `closeAllEditors` and
//   `removeGroup` take no focus option (vanilla `$closeGroup` ignores it
//   too).
// - State machine: TabClosed (workbench close request issued) ->
//   GroupClosed (empty group removed) -> Notified (Sky's
//   `sky:editor:tabsChanged` snapshot diff reaches Cocoon as
//   `$acceptTabOperation` close / `$acceptTabsChanged` resync).
//
// Limits:
// - Close is best-effort and not awaited: without an exposed
//   `EditorGroups` (or `Editor`) service, or without a matching tab/group,
//   the intent is dropped and the next `sky:editor:tabsChanged` snapshot
//   restores Mountain's mirror (a closed tab re-opens). Dirty-editor
//   confirmation may veto the close; the snapshot then re-opens the tab.
//   Promise rejections are swallowed.
// - Only the main workbench editor part's groups are visible through
//   `EditorGroups.groups`; auxiliary/modal parts are not resolved.

export default async (Runtime: EditorOperationsRuntime): Promise<void> => {
	const { Register } = Runtime.Dependencies;

	await Register(SkyEvent.EditorTabClose, (Payload: any) =>
		HandleEditorTabClose(Runtime, Payload),
	);

	await Register(SkyEvent.EditorTabGroupClose, (Payload: any) =>
		HandleEditorTabGroupClose(Runtime, Payload),
	);
};
