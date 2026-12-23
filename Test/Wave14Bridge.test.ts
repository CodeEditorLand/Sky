/**
 * # Sky/Test/Wave14Bridge.test.ts: static wiring gate for wave-14 bridge depth
 *
 * @module Test/Wave14Bridge
 *
 * ## Contract
 *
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
 * - Message actions keep their offered order; Mountain returns the selected
 *   action's numeric `handle` (or its index) and `null` on dismissal, while a
 *   message with no items only emits `sky://notification/show`.
 * - `debug.removeBreakpoints` matches by preserved id first, then by URI +
 *   1-based line + 0-based column for source breakpoints, function name plus
 *   condition/hitCondition, and data id/label; Mountain's emitters carry the
 *   matching `id`, `line`/`character`, `lineNumber`/`column` and `location`.
 * - Wave-14 P2 fixes: TreeView pending attach retries until the view resolves,
 *   task completion matches workbench id/identifier before an unambiguous
 *   name, inline completions forward the whole annotated reply, SCM applies
 *   input-box edits through `applyEdits`, TestProvider sidecar runs are
 *   handled, and the test Range uses the exposed `Range` service.
 * - Ack shapes: `WindowDialogs::SaveAll` replies the boolean `true` (matching
 *   `$saveAll`'s `Promise<boolean>`) and `ShowOpenDialog` replies `null` when
 *   cancelled.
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

const EditorAndOutput = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput.ts",
);

const UIRequests = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallUIRequests.ts",
);

const DebugBridge = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallDebug.ts",
);

const TreeView = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallTreeView.ts",
);

const TasksAndDecorations = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations.ts",
);

const InlineCompletions = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallInlineCompletions.ts",
);

const SCM = Read("Element/Sky/Source/Function/Sky/Bridge/InstallSCM.ts");

const Tests = Read("Element/Sky/Source/Function/Sky/Bridge/InstallTests.ts");

const WindowUI = Read(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/WindowUI.rs",
);

const ShowMessage = Read(
	"Element/Mountain/Configuration/Source/RPC/CocoonService/GenericRequest/WindowDialogs/ShowMessage.rs",
);

const DebugEffect = Read(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/Debug.rs",
);

const Notebooks = Read(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/MainThread/MainThreadNotebooks.rs",
);

const ShowTextDocumentRPC = Read(
	"Element/Mountain/Configuration/Source/RPC/CocoonService/Window/ShowTextDocument.rs",
);

const SaveAllAck = Read(
	"Element/Mountain/Configuration/Source/RPC/CocoonService/GenericRequest/WindowDialogs/SaveAll.rs",
);

const ShowOpenDialogAck = Read(
	"Element/Mountain/Configuration/Source/RPC/CocoonService/GenericRequest/WindowDialogs/ShowOpenDialog.rs",
);

describe("wave-14 bridge depth", () => {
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
			"await Wb.commands.executeCommand(\"_workbench.open\", Target, [",
			Handler,
		);

		expect(Handler).toBeGreaterThanOrEqual(0);

		expect(External).toBeGreaterThan(Handler);

		expect(Open).toBeGreaterThan(External);
	});

	it("routes WindowUI OpenUri external schemes straight to OpenExternal", () => {
		for (const Marker of [
			"fn IsExternalOpenScheme(Scheme:&str) -> bool {",
			"| \"ftps\" | \"tel\" | \"callto\" | \"sms\"",
			'"Window.OpenUri" | "openUri" => {',
			"if IsExternalOpenScheme(&Scheme) {",
			"crate::IPC::WindServiceHandlers::NativeHost::OpenExternal::Fn(",
			"Ok(json!(Opened)),",
			"Ok(json!(true)),",
			"Ok(json!(false))",
			'"sky://editor/openDocument"',
			"SendUserInterfaceRequest(",
		]) {
			expect(WindowUI, Marker).toContain(Marker);
		}

		const Arm = WindowUI.indexOf('"Window.OpenUri" | "openUri" => {');

		const External = WindowUI.indexOf(
			"if IsExternalOpenScheme(&Scheme) {",
			Arm,
		);

		const Editor = WindowUI.indexOf(
			'"sky://editor/openDocument"',
			Arm,
		);

		expect(Arm).toBeGreaterThanOrEqual(0);

		expect(External).toBeGreaterThan(Arm);

		expect(Editor).toBeGreaterThan(External);

		// The external branch returns before the Sky UI request is built.
		const ExternalReturn = WindowUI.indexOf("Ok(json!(false))", External);

		expect(ExternalReturn).toBeGreaterThan(External);

		expect(Editor).toBeGreaterThan(ExternalReturn);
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
			"typeof Options.pinned === \"boolean\"",
			"const Target = BuildOpenArg(OpenDocumentTarget(URIValue));",
			"await Wb.commands.executeCommand(\"_workbench.open\", Target, [",
			"preserveFocus: PreserveFocus,",
			"if (Selection !== undefined && Selection !== null) {",
			"if (typeof Pinned === \"boolean\") OpenOptions.pinned = Pinned;",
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

	it("message actions return the numeric handle in offered order", () => {
		for (const Marker of [
			"pub(crate) fn ActionHandle(Items:&[Value], Selected:&str) -> Option<u64> {",
			"Value::String(Title) => Title == Selected,",
			'Object.get("title").and_then(Value::as_str) == Some(Selected)',
			".unwrap_or(Index as u64)",
		]) {
			expect(ShowMessage, Marker).toContain(Marker);
		}

		for (const Marker of [
			"if Items.is_empty() {",
			'"sky://notification/show"',
			'"sky://ui/show-message-request"',
			'"RequestIdentifier": Nonce,',
			'"Options": { "Actions": Actions },',
			"crate::RPC::CocoonService::GenericRequest::WindowDialogs::ShowMessage::ActionHandle(",
			"Some(Handle) => Ok(json!(Handle)),",
			"None => Ok(json!(null)),",
		]) {
			expect(WindowUI, Marker).toContain(Marker);
		}

		for (const Marker of [
			"Raw?.RequestIdentifier",
			"Options?.Actions ??",
			"(Array.isArray(Options) ? Options : undefined)",
			"isCloseAffordance",
			"void ResolveUIRequest(Raw.RequestIdentifier, null);",
			"NotificationSvc.notify",
			"const ResolveOnce = (Title: string | null) => {",
			"FallbackTimer",
		]) {
			expect(UIRequests, Marker).toContain(Marker);
		}
	});

	it("debug removeBreakpoints matches by id, then line and column", () => {
		for (const Marker of [
			"await Register(SkyEvent.DebugRemoveBreakpoints, (Payload: any) => {",
			"const BreakpointPosition = (",
			"Agnostic.lineNumber",
			"RawColumn - 1",
			"BpLine !== Position.Line + 1",
			"const MatchSource = (",
			"const MatchFunction = (Bp: any, Record: BreakpointRecord): boolean => {",
			"const MatchData = (Bp: any, Record: BreakpointRecord): boolean => {",
			"Bp?.getId?.() === Id",
			"RemoveIds.add(Found)",
			"RemoveFunctionIds.add(Found)",
			"RemoveDataIds.add(Found)",
			"DebugService.removeBreakpoints([...RemoveIds])",
			"DebugService.removeFunctionBreakpoints(Id)",
			"DebugService.removeDataBreakpoints(Id)",
			"functionName ?? Record?.name",
			"dataId ?? Record?.src?.dataId",
		]) {
			expect(DebugBridge, Marker).toContain(Marker);
		}

		for (const Marker of [
			'"sky://debug/addBreakpoints"',
			'"sky://debug/removeBreakpoints"',
			'"character": Character,',
			'"column": Character + 1,',
			'"line": LineNumber,',
			'"lineNumber": LineNumber + 1,',
			'"location": {',
			'Record["line"] = json!(ZeroLine);',
			'Record["lineNumber"] = json!(Entry.line);',
			'Record["character"] = json!(ZeroCharacter);',
			'Record["column"] = json!(Column);',
		]) {
			expect(DebugEffect, Marker).toContain(Marker);
		}
	});

	it("wave-14 P2 fixes stay in place", () => {
		for (const Marker of [
			"const PendingAttach = new Set<string>();",
			"Views.onDidChangeViewVisibility(() => RetryPendingAttachments());",
			"const RetryPendingAttachments = (): void => {",
			"PendingAttach.add(ViewID);",
			"PendingAttach.delete(ViewID)",
		]) {
			expect(TreeView, Marker).toContain(Marker);
		}

		for (const Marker of [
			"const TaskIdToName = new Map<string, TrackedTask>();",
			'await RunMountainEffect("customExecutionComplete", [',
			"Tasks.onDidStateChange((Event: any) => {",
			"Tracked.WorkbenchId === TaskID",
			"Tracked.Identifier === Identifier",
			"if (NameMatches.length === 1) return NameMatches[0];",
			'Kind !== "processEnded"',
			'Kind !== "end"',
			'Kind !== "terminated"',
		]) {
			expect(TasksAndDecorations, Marker).toContain(Marker);
		}

		for (const Marker of [
			"const Response = (await Invoke(\"MountainIPCInvoke\", {",
			"const RawItems = Array.isArray(Response?.items)",
			"commands?: unknown[]",
			"enableForwardStability",
			"suppressSuggestions",
			"keepOnSelectionChange",
		]) {
			expect(InlineCompletions, Marker).toContain(Marker);
		}

		for (const Marker of [
			"const ApplyEdits = (): boolean => {",
			'if (typeof InputModel?.applyEdits !== "function") return false;',
			"InputModel.applyEdits([",
		]) {
			expect(SCM, Marker).toContain(Marker);
		}

		for (const Marker of [
			"const RangeCtor = (globalThis as any).__CEL_SERVICES__?.Range;",
			"const HandleTestProviderRunStarted: Handler = (Payload: any): void => {",
			"const HandleTestProviderRunStatusChanged: Handler = (Payload: any): void => {",
			"SkyEvent.TestRunStarted",
			"SkyEvent.TestRunStatusChanged",
			"ExtHostTesting$provideTestFollowups",
		]) {
			expect(Tests, Marker).toContain(Marker);
		}

		for (const Marker of [
			'"ExtHostNotebook$releaseNotebookCellStatusBarItems"',
			"get(\"cacheId\")",
			"json!([CacheId]),",
		]) {
			expect(Notebooks, Marker).toContain(Marker);
		}

		for (const Marker of [
			"super::super::FileSystem::Ok::Fn(",
			"&json!(true),",
			'"includeUntitled": IncludeUntitled',
		]) {
			expect(SaveAllAck, Marker).toContain(Marker);
		}

		for (const Marker of [
			"Ok(Some(Paths)) => {",
			"super::super::FileSystem::Ok::Fn(RequestID, &json!(URIs))",
			"&Value::Null,",
		]) {
			expect(ShowOpenDialogAck, Marker).toContain(Marker);
		}
	});
});
