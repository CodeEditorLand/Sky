/**
 * # Sky/Test/EditorBridge.test.ts: behavior tests for the editor bridge installers.
 *
 * @module Test/EditorBridge
 *
 * ## Contract
 *
 * - `InstallEditorOperations` registers `sky://editor/tab-close` and
 *   `sky://editor/tab-group-close` as the shared inbound close channels (no
 *   Mountain `MainThreadEditors` arm emits them: the generated MainThread
 *   ownership gate refused the wire methods and the stock renderer owns the
 *   tab close flow), resolves tabs/groups against
 *   `__CEL_SERVICES__.EditorGroups`, closes editors through
 *   `group.closeEditors(editors, { preserveFocus })`, closes groups through
 *   `group.closeAllEditors()` and removes an emptied group with
 *   `EditorGroups.removeGroup(group)`.
 * - Workbench event wiring is idempotent and retried on `cel:services-ready`:
 *   save, active-editor, model-content, diff, visible-editor, tab/group and
 *   inset-close listeners attach when services appear after install and never
 *   double-subscribe on repeated events.
 * - `InstallEditorAndOutput` routes `EditorOpenDocument` external schemes
 *   (`http`, `https`, ...) to `nativeHost:openExternal` without opening an
 *   editor tab and resolves the round-trip; `file` documents open through
 *   `_workbench.open` with the 1-based viewColumn converted to the 0-based
 *   group column.
 * - `WindowShowTextDocument` normalizes `position` to the 1-based
 *   `viewColumn` (`-2` = `Beside`, active = `null`), forwards
 *   `preserveFocus`/`selection`/`pinned`, opens `_workbench.open` and replies
 *   with `{ editorId, uri, viewColumn, preserveFocus }` (computed from
 *   `EditorGroups`).
 * - Mountain's `MainThreadEditors` emits no tab-close payloads (the refused
 *   `MainThreadEditors` wire arms are gone and the stock renderer owns the tab
 *   close flow), `DispatchMatch` preserves `Tab.input`, Cocoon's `EditorFlow`
 *   normalizes the tab input descriptor, and Mountain's `WindowUI` mirrors the
 *   show-text-document normalization (cross-package source contract checks;
 *   Mountain and Cocoon are not executed from Sky's test runner).
 * - `MUST` fail on any violation; no silent skip.
 *
 * The test bodies, helper builders and captured workbench source fixtures live
 * under `Test/EditorBridge/`: the behavioral bodies and shared builders in
 * `Function/`, and the captured source texts and native extension-host RPC
 * global view in `Value/`; this module is the thin Vitest router that
 * registers them in original order.
 *
 * ## Limits
 *
 * - Fake editor groups expose only the close/count surface the installer
 *   reads; the real workbench editor part is not executed.
 */

import { afterEach, describe, it } from "vitest";

import ApplyFireAndForgetEditorEditsUnderNativeRPCTest from "./EditorBridge/Function/ApplyFireAndForgetEditorEditsUnderNativeRPC.js";

import ApplyFlatUpstreamFileEditsTest from "./EditorBridge/Function/ApplyFlatUpstreamFileEdits.js";

import ApplyGroupedEditsForMultipleResourcesTest from "./EditorBridge/Function/ApplyGroupedEditsForMultipleResources.js";

import ApplyMixedWorkspaceEditInExtensionHostOrderTest from "./EditorBridge/Function/ApplyMixedWorkspaceEditInExtensionHostOrder.js";

import ApplyRawEditorApplyEditsTest from "./EditorBridge/Function/ApplyRawEditorApplyEdits.js";

import ApplyTextEditsThroughBulkEditWithoutEditorTest from "./EditorBridge/Function/ApplyTextEditsThroughBulkEditWithoutEditor.js";

import ApplyTextEditsUnderNativeRPCTest from "./EditorBridge/Function/ApplyTextEditsUnderNativeRPC.js";

import ApplyWorkspaceEditUnderNativeRPCTest from "./EditorBridge/Function/ApplyWorkspaceEditUnderNativeRPC.js";

import CloseRequestedTabsTest from "./EditorBridge/Function/CloseRequestedTabs.js";

import ConvertExtensionHostTypeTwoToFlatResourceTextEditTest from "./EditorBridge/Function/ConvertExtensionHostTypeTwoToFlatResourceTextEdit.js";

import ConvertFileEditsToFlatResourceFileEditTest from "./EditorBridge/Function/ConvertFileEditsToFlatResourceFileEdit.js";

import ConvertGroupedTextToFlatResourceTextEditTest from "./EditorBridge/Function/ConvertGroupedTextToFlatResourceTextEdit.js";

import FallbackToBulkEditWhenExecuteEditsRefusedTest from "./EditorBridge/Function/FallbackToBulkEditWhenExecuteEditsRefused.js";

import FallbackToDirectModelEditsTest from "./EditorBridge/Function/FallbackToDirectModelEdits.js";

import MatchOpenModelAcrossURICaseAndEncodingTest from "./EditorBridge/Function/MatchOpenModelAcrossURICaseAndEncoding.js";

import MountainAndCocoonTabInputTest from "./EditorBridge/Function/MountainAndCocoonTabInput.js";

import MountainShowTextDocumentNormalizationTest from "./EditorBridge/Function/MountainShowTextDocumentNormalization.js";

import MountainTabClosePayloadsTest from "./EditorBridge/Function/MountainTabClosePayloads.js";

import OpenFileThroughWorkbenchTest from "./EditorBridge/Function/OpenFileThroughWorkbench.js";

import PreserveVersionAndMetadataOnFlatResourceTextEditTest from "./EditorBridge/Function/PreserveVersionAndMetadataOnFlatResourceTextEdit.js";

import ReattachLateServiceListenersTest from "./EditorBridge/Function/ReattachLateServiceListeners.js";

import ResolveFalseUnderNativeRPCWhenBulkEditRejectsTest from "./EditorBridge/Function/ResolveFalseUnderNativeRPCWhenBulkEditRejects.js";

import ResolveFalseWhenBulkEditRejectsWithoutModelTest from "./EditorBridge/Function/ResolveFalseWhenBulkEditRejectsWithoutModel.js";

import ResolveFalseWhenBulkEditReportsNotAppliedTest from "./EditorBridge/Function/ResolveFalseWhenBulkEditReportsNotApplied.js";

import ResolveFalseWhenMixedFileOperationFailsTest from "./EditorBridge/Function/ResolveFalseWhenMixedFileOperationFails.js";

import RestoreNativeExtensionHostRPC from "./EditorBridge/Function/RestoreNativeExtensionHostRPC.js";

import RouteExternalDocumentToOpenExternalTest from "./EditorBridge/Function/RouteExternalDocumentToOpenExternal.js";

import ShowTextDocumentBesideAndExternalTest from "./EditorBridge/Function/ShowTextDocumentBesideAndExternal.js";

import ShowTextDocumentNormalizeAndReplyTest from "./EditorBridge/Function/ShowTextDocumentNormalizeAndReply.js";

describe("editor tab close behavior", () => {
	it(
		"closes requested tabs through EditorGroups.closeEditors and removes emptied groups",

		CloseRequestedTabsTest,
	);
});

describe("editor open/show behavior", () => {
	it(
		"routes external EditorOpenDocument schemes to nativeHost:openExternal without an editor tab",

		RouteExternalDocumentToOpenExternalTest,
	);

	it(
		"opens a file through _workbench.open with the 0-based group column",

		OpenFileThroughWorkbenchTest,
	);

	it(
		"applies mixed WorkspaceEdit text edits and file operations in ext-host order",

		ApplyMixedWorkspaceEditInExtensionHostOrderTest,
	);

	it(
		"resolves false when a file operation in a mixed WorkspaceEdit fails",

		ResolveFalseWhenMixedFileOperationFailsTest,
	);

	it(
		"converts grouped text edits into flat ResourceTextEdit entries for BulkEdit.apply",

		ConvertGroupedTextToFlatResourceTextEditTest,
	);

	it(
		"applies grouped edits for multiple resources through one BulkEdit.apply call",

		ApplyGroupedEditsForMultipleResourcesTest,
	);

	it(
		"converts extHostTypes _type:2 workspace edit entries into flat ResourceTextEdit entries",

		ConvertExtensionHostTypeTwoToFlatResourceTextEditTest,
	);

	it(
		"preserves version ids and metadata on flat ResourceTextEdit entries",

		PreserveVersionAndMetadataOnFlatResourceTextEditTest,
	);

	it(
		"converts file edit entries into flat ResourceFileEdit shapes for BulkEdit.apply",

		ConvertFileEditsToFlatResourceFileEditTest,
	);

	it(
		"matches open models across URI case and encoding differences and uses the model URI",

		MatchOpenModelAcrossURICaseAndEncodingTest,
	);

	it(
		"falls back to direct model edits with canonical URI matching when BulkEdit rejects",

		FallbackToDirectModelEditsTest,
	);

	it(
		"applies Mountain's raw { uri, edits } editor/applyEdits shape",

		ApplyRawEditorApplyEditsTest,
	);

	it(
		"applies flat upstream file edits through Mountain IPC and routes copy through BulkEdit",

		ApplyFlatUpstreamFileEditsTest,
	);

	it(
		"resolves false when BulkEdit reports isApplied false",

		ResolveFalseWhenBulkEditReportsNotAppliedTest,
	);

	it(
		"resolves false when BulkEdit rejects and no open model matches the URI",

		ResolveFalseWhenBulkEditRejectsWithoutModelTest,
	);

	it(
		"showTextDocument normalizes position/options and replies with the editor id",

		ShowTextDocumentNormalizeAndReplyTest,
	);

	it(
		"showTextDocument maps position -2 to Beside and external schemes to openExternal",

		ShowTextDocumentBesideAndExternalTest,
	);

	describe("native extension-host RPC keeps editor apply paths active", () => {
		afterEach(RestoreNativeExtensionHostRPC);

		it(
			"applies WorkspaceEdit through BulkEdit.apply under native RPC and resolves only after it",

			ApplyWorkspaceEditUnderNativeRPCTest,
		);

		it(
			"resolves false under native RPC when BulkEdit.apply rejects and no model matches",

			ResolveFalseUnderNativeRPCWhenBulkEditRejectsTest,
		);

		it(
			"applies fire-and-forget editor/applyEdits under native RPC",

			ApplyFireAndForgetEditorEditsUnderNativeRPCTest,
		);

		it(
			"applies editor/apply-text-edits under native RPC while keeping the stock-renderer forwarders skipped",

			ApplyTextEditsUnderNativeRPCTest,
		);

		it(
			"falls back to flat BulkEdit.apply for editor/apply-text-edits when executeEdits is refused",

			FallbackToBulkEditWhenExecuteEditsRefusedTest,
		);

		it(
			"applies editor/apply-text-edits through BulkEdit when no editor is listed",

			ApplyTextEditsThroughBulkEditWithoutEditorTest,
		);
	});
});

describe("editor bridge cross-package contracts", () => {
	it(
		"Mountain MainThreadEditors emits no tab-close payloads; the stock renderer owns the close flow",

		MountainTabClosePayloadsTest,
	);

	it(
		"Mountain preserves and Cocoon normalizes the tab input descriptor",

		MountainAndCocoonTabInputTest,
	);

	it(
		"Mountain mirrors the showTextDocument normalization",

		MountainShowTextDocumentNormalizationTest,
	);
});

describe("editor operations late cel:services-ready wiring", () => {
	it(
		"re-attaches save, active-editor, diff, visible-editor, tab and inset-close listeners once services appear",

		ReattachLateServiceListenersTest,
	);
});
