/**
 * # Sky/Test/Wave13Bridge.test.ts: static wiring gate for wave-13 bridge depth
 *
 * @module Test/Wave13Bridge
 *
 * ## Contract
 *
 * - Tab close: `InstallEditorOperations` registers `sky://editor/tab-close`
 *   and `sky://editor/tab-group-close`, resolves the requested tabs/groups
 *   against `__CEL_SERVICES__.EditorGroups`, closes through
 *   `group.closeEditors(editors, { preserveFocus })` / `group.closeAllEditors()`
 *   (with `IEditorService` and `group.closeEditor` fallbacks) and removes an
 *   emptied group with `EditorGroups.removeGroup(group)`. Mountain's
 *   `MainThreadEditors` emits both channels with `preserveFocus`, `tabIds`/
 *   `tabs` and `groupIds`/`groups`; the close is best-effort and the next
 *   `sky:editor:tabsChanged` snapshot keeps the mirror coherent.
 * - `Tab.input`: `DescribeTabInput` emits the vanilla `AnyInputDto`
 *   (`kind` = `TabInputKind`, 0-11) for merge, text, side-by-side, notebook,
 *   custom editor, webview, terminal, text/notebook diff, interactive, chat and
 *   multi-diff inputs, and the tab snapshot sends it as `input`; Mountain's
 *   `TabSnapshotDto` preserves the descriptor verbatim and Cocoon's
 *   `EditorFlow.NormalizeTabInput` maps it back to `TabInputKind` (unknown
 *   explicit inputs become `UnknownInput`, legacy snapshots without `input`
 *   still infer text/unknown from `uri`).
 * - Comments replay: `InstallComments` fetches Mountain's full
 *   `sky:comments:snapshot` on install and on `cel:services-ready` (and
 *   `cel:comments:refresh`), applies `{ controllers, threads, activeThread }`
 *   through `ApplySeed(Answer, true)`, and keeps the local seed path;
 *   `CommentsProvider::CommentsSnapshot` builds that snapshot and
 *   `DispatchMatch` answers the command.
 * - Notebook events: `InstallNotebooks` registers
 *   `sky://notebook/editor-properties-changed` and
 *   `sky://notebook/document-changed`, relays `cel:notebook:*`, forwards
 *   `ExtHostNotebookEditors$acceptEditorPropertiesChanged` (+
 *   `$acceptEditorViewColumns`) and
 *   `ExtHostNotebookDocuments$acceptModelChanged` through `cocoon:notify`;
 *   Mountain emits both channels; Cocoon overrides the notebook document
 *   change route to revive kind 8/9 output buffers and wrap the event in
 *   `SerializableObjectWithBuffers`.
 * - Tree icon: Cocoon's `TreeItemOf` preserves a vanilla `{ light, dark }` pair
 *   as `icon` + `iconDark`; Sky's `ToTreeItem` emits the workbench
 *   `{ light, dark }` URI pair when both halves resolve and keeps
 *   `iconName`/`iconDarkName`.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Static source inspection only; it does not execute the bridge, the
 *   workbench or Mountain.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(LandRoot, Relative), "utf8");

const EditorOperations = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallEditorOperations.ts",
);

const MainThreadEditors = Read(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/MainThread/MainThreadEditors.rs",
);

const DispatchMatch = Read(
	"Element/Mountain/Configuration/Source/IPC/WindServiceHandlers/DispatchMatch.rs",
);

const EditorFlow = Read(
	"Element/Cocoon/Source/Protocol/EditorFlow.ts",
);

const Comments = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallComments.ts",
);

const CommentsProvider = Read(
	"Element/Mountain/Configuration/Source/Environment/CommentsProvider.rs",
);

const Notebooks = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallNotebooks.ts",
);

const MainThreadNotebooks = Read(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/MainThread/MainThreadNotebooks.rs",
);

const Reverse = Read("Element/Cocoon/Source/Protocol/Reverse.ts");

const TreeView = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallTreeView.ts",
);

describe("wave-13 bridge depth", () => {
	it("closes workbench tabs and groups through the exposed EditorGroups service", () => {
		for (const Token of [
			'await Register("sky://editor/tab-close"',
			'await Register("sky://editor/tab-group-close"',
			"ResolveEditorGroups",
			"ListEditorGroups",
			"closeEditors(Editors, Options)",
			"closeAllEditors()",
			"EditorGroups.removeGroup(Group)",
			"Payload?.tabIds",
			"Payload?.tabs",
			"Payload?.groupIds",
			"Payload?.groups",
			"Payload?.preserveFocus",
		]) {
			expect(EditorOperations, Token).toContain(Token);
		}

		for (const Token of [
			'"sky://editor/tab-close"',
			'"sky://editor/tab-group-close"',
			'"tabIds": Requested',
			'"tabs": CloseEntries',
			'"groupIds": Requested',
			'"groups": CloseGroups',
			'"preserveFocus": PreserveFocus',
		]) {
			expect(MainThreadEditors, Token).toContain(Token);
		}
	});

	it("describes every tab input kind and preserves it through Mountain and Cocoon", () => {
		for (const Token of [
			"const TabInputKind = {",
			"Unknown: 0",
			"TextInput: 1",
			"TextDiff: 2",
			"TextMerge: 3",
			"NotebookInput: 4",
			"NotebookDiff: 5",
			"CustomEditor: 6",
			"WebviewEditor: 7",
			"TerminalEditor: 8",
			"InteractiveEditor: 9",
			"ChatEditor: 10",
			"MultiDiffEditor: 11",
			"const DescribeTabInput =",
			"input: DescribeTabInput(E, URI)",
		]) {
			expect(EditorOperations, Token).toContain(Token);
		}

		for (const Token of [
			"Input:Option<Value>",
			'Dto["input"] = Input.clone()',
			'NormalizedTab["input"] = Input.clone()',
			'Entry["input"] = Input.clone()',
			"tab_snapshot_dto_preserves_input_descriptor",
		]) {
			expect(DispatchMatch, Token).toContain(Token);
		}

		for (const Token of [
			"const TabInputKind = {",
			"function NormalizeTabInput(",
			"case TabInputKind.NotebookInput:",
			"case TabInputKind.NotebookDiff:",
			"case TabInputKind.TextDiff:",
			"case TabInputKind.MultiDiffEditor:",
			"kind: TabInputKind.Unknown",
			"RawInput !== undefined",
		]) {
			expect(EditorFlow, Token).toContain(Token);
		}
	});

	it("replays Mountain's comment snapshot on install and services-ready", () => {
		for (const Token of [
			'"sky:comments:snapshot"',
			"const FetchSnapshot =",
			"ApplySeed(Answer, true)",
			"await FetchSnapshot();",
			'"cel:services-ready"',
			'"cel:comments:refresh"',
			"CommentsThreadsChanged",
			"updateComments",
		]) {
			expect(Comments, Token).toContain(Token);
		}

		for (const Token of [
			"pub fn CommentsSnapshot",
			'"activeThread": ActiveThread',
			'"controllers": Controllers',
			'"threads": Threads',
			"CommentingRanges",
		]) {
			expect(CommentsProvider, Token).toContain(Token);
		}

		for (const Token of [
			'"sky:comments:snapshot"',
			"CommentsSnapshot(",
		]) {
			expect(DispatchMatch, Token).toContain(Token);
		}
	});

	it("forwards notebook editor properties and document changes to Cocoon", () => {
		for (const Token of [
			'"sky://notebook/editor-properties-changed"',
			'"sky://notebook/document-changed"',
			"ForwardEditorProperties",
			"ExtHostNotebookEditors$acceptEditorPropertiesChanged",
			"ExtHostNotebookEditors$acceptEditorViewColumns",
			"ExtHostNotebookDocuments$acceptModelChanged",
			'"cel:notebook:editor-properties-changed"',
			'"cel:notebook:document-changed"',
			"NotifyCocoon",
		]) {
			expect(Notebooks, Token).toContain(Token);
		}

		for (const Token of [
			"fn EmitNotebookEditorProperties",
			'"sky://notebook/editor-properties-changed"',
			"fn EmitNotebookDocumentChanged",
			'"sky://notebook/document-changed"',
			'"rawEvents": RawEvents',
			'"versionId"',
		]) {
			expect(MainThreadNotebooks, Token).toContain(Token);
		}

		for (const Token of [
			"Wave13NormalizeNotebookChangeEvents",
			"Wave13NotebookDocumentChangeRoute",
			'"ExtHostNotebookDocuments$acceptModelChanged"',
			"Wave7NormalizeNotebookItem(Item)",
			"Wave7WrapSerializable({",
			"VersionId",
			"NewMetadata",
		]) {
			expect(Reverse, Token).toContain(Token);
		}
	});

	it("preserves the {light,dark} tree icon pair through Cocoon and Sky", () => {
		for (const Token of [
			"const IconPair =",
			'("light" in Item.icon || "dark" in Item.icon)',
			"const IconDark = IconStringOf(Item.iconDark ?? IconPair?.dark);",
			"iconDark: IconDark.length > 0 ? IconDark : undefined,",
		]) {
			expect(Reverse, Token).toContain(Token);
		}

		for (const Token of [
			"const IconDarkName =",
			"const DarkIcon = ResolveIcon(IconDarkName);",
			"dark: DarkIcon.Components,",
			"light: LightIcon.Components,",
			"icon: IconComponents,",
			"iconDark: DarkIcon.Components,",
			"iconDarkName: IconDarkName,",
		]) {
			expect(TreeView, Token).toContain(Token);
		}
	});
});
