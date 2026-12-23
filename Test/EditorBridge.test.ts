/**
 * # Sky/Test/EditorBridge.test.ts: static wiring gate for the editor bridge paths.
 *
 * @module Test/EditorBridge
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
 * - `env.openExternal` external schemes route through Mountain's
 *   `NativeHost/OpenExternal` without a Sky UI request; `EditorOpenDocument`
 *   accepts the `{ RequestIdentifier, Payload }` wrapper and the bare
 *   `{ uri, viewColumn }` object, resolves the round-trip exactly once, sends
 *   external schemes to `nativeHost:openExternal`, and opens `file`/`untitled`
 *   documents through `_workbench.open` with `BuildOpenArg` and the
 *   `vscode.open` fallback.
 * - `showTextDocument` normalizes `[uri, options]` and object payloads, maps
 *   the 0-based `position` to the 1-based `viewColumn` (`-2` = `Beside`,
 *   active = `null`), forwards `preserveFocus`/`selection`/`pinned`, calls
 *   `_workbench.open`, and replies with the computed `editorId` plus the URI,
 *   `viewColumn` and `preserveFocus`; Mountain's `WindowUI` performs the same
 *   normalization and returns Sky's reply.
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

const EditorFlow = Read("Element/Cocoon/Source/Protocol/EditorFlow.ts");

const EditorAndOutput = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput.ts",
);

const WindowUI = Read(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/WindowUI.rs",
);

const ShowTextDocumentRPC = Read(
	"Element/Mountain/Configuration/Source/RPC/CocoonService/Window/ShowTextDocument.rs",
);

describe("Sky editor bridge wiring", () => {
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

	it("routes env.openExternal schemes and EditorOpenDocument wrapper shapes", () => {
		for (const Marker of [
			"const EditorOpenExternalSchemes = new Set([",

			'"http",',

			'"https",',

			'"mailto",',

			'"x-github-client",',

			'"vsls",',

			"const OpenExternalUri = async (URI: string): Promise<boolean> => {",

			'method: "nativeHost:openExternal",',

			"await Register(SkyEvent.EditorOpenDocument, async (RawPayload: any) => {",

			"RawPayload?.RequestIdentifier",

			"const Payload = RawPayload?.Payload ?? RawPayload;",

			"const Resolve = (Result: unknown): void => {",

			"if (Resolved) return;",

			"void ResolveUIRequest(RequestIdentifier, Result);",

			"if (EditorOpenExternalSchemes.has(OpenDocumentScheme(URIString))) {",

			"const Opened = await OpenExternalUri(URIString);",

			"Resolve(Opened);",

			"const Target = BuildOpenArg(OpenDocumentTarget(URIValue));",

			'await Wb.commands.executeCommand("_workbench.open", Target, [',

			"{ preserveFocus: false },",

			'"vscode.open",',

			"Resolve(true);",
		]) {
			expect(EditorAndOutput, Marker).toContain(Marker);
		}

		// The wrapper is unwrapped before the URI is read, and the external
		// branch returns before the workbench open, so no editor tab opens for
		// an external scheme.
		const Handler = EditorAndOutput.indexOf(
			"await Register(SkyEvent.EditorOpenDocument",
		);

		const External = EditorAndOutput.indexOf(
			"if (EditorOpenExternalSchemes.has(OpenDocumentScheme(URIString))) {",

			Handler,
		);

		const Open = EditorAndOutput.indexOf(
			'await Wb.commands.executeCommand("_workbench.open", Target, [',

			Handler,
		);

		expect(Handler).toBeGreaterThanOrEqual(0);

		expect(External).toBeGreaterThan(Handler);

		expect(Open).toBeGreaterThan(External);
	});

	it("showTextDocument normalizes options and replies with the editor id", () => {
		for (const Marker of [
			"await Register(SkyEvent.WindowShowTextDocument, async (RawPayload: any) => {",

			"RawPayload?.RequestIdentifier",

			"const Payload = RawPayload?.Payload ?? RawPayload;",

			'typeof Options.position === "number"',

			"Position + 1",

			"Position === -2",

			"Options.preserveFocus === true",

			"const Selection = Options.selection ?? Nested.selection;",

			'typeof Options.pinned === "boolean"',

			"const Target = BuildOpenArg(OpenDocumentTarget(URIValue));",

			'await Wb.commands.executeCommand("_workbench.open", Target, [',

			"preserveFocus: PreserveFocus,",

			"if (Selection !== undefined && Selection !== null) {",

			'if (typeof Pinned === "boolean") OpenOptions.pinned = Pinned;',

			"editorId: ComputeEditorId(),",

			"preserveFocus: PreserveFocus,",

			"uri: URIValue,",

			"viewColumn: ViewColumn,",

			'"vscode.open",',

			"ViewColumn === null ? undefined : ViewColumn,",

			"Resolve(null);",
		]) {
			expect(EditorAndOutput, Marker).toContain(Marker);
		}

		for (const Marker of [
			"fn ShowViewColumnFromPosition(Position:i64) -> Option<i64> {",

			"Some(Position + 1)",

			"Some(-2)",

			"fn ShowTextDocumentPayload(Parameters:&Value) -> Value {",

			'"preserveFocus": PreserveFocus,',

			'"uri": URI,',

			'"viewColumn": ViewColumn,',

			'Payload["selection"] = Selection;',

			'Payload["pinned"] = Pinned;',

			'"sky://window/showTextDocument"',

			"SendUserInterfaceRequest(",
		]) {
			expect(WindowUI, Marker).toContain(Marker);
		}

		for (const Marker of [
			'"preserveFocus": Request.preserve_focus,',

			"let ViewColumn = ViewColumnOf(Request.view_column);",

			"2..=10 => Some(i64::from(Column - 1)),",

			'"sky://window/showTextDocument"',
		]) {
			expect(ShowTextDocumentRPC, Marker).toContain(Marker);
		}
	});
});
