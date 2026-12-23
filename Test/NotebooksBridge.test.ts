/**
 * # Sky/Test/NotebooksBridge.test.ts: static wiring gate for the notebook bridge paths.
 *
 * @module Test/NotebooksBridge
 *
 * ## Contract
 *
 * - Notebook events: `InstallNotebooks` registers
 *   `sky://notebook/editor-properties-changed` and
 *   `sky://notebook/document-changed`, relays `cel:notebook:*`, forwards
 *   `ExtHostNotebookEditors$acceptEditorPropertiesChanged` (+
 *   `$acceptEditorViewColumns`) and
 *   `ExtHostNotebookDocuments$acceptModelChanged` through `cocoon:notify`;
 *   Mountain emits both channels; Cocoon overrides the notebook document
 *   change route to revive kind 8/9 output buffers and wrap the event in
 *   `SerializableObjectWithBuffers`.
 * - Notebook kernels: `MainThreadNotebooks` emits the four
 *   `sky://notebook/kernel-registered|updated|removed|affinity` channels and
 *   `InstallNotebooks` mirrors each kernel, registers it through
 *   `INotebookKernelService.registerKernel`, forwards selection to
 *   `ExtHostNotebookKernels$acceptNotebookAssociation`, and executes/cancels
 *   through `ExtHostNotebookKernels$executeCells`/`$cancelCells`.
 * - Notebook cell edits: `InstallNotebooks` binds workbench notebook models
 *   (`BindNotebookModels`, `NotebookCellsChangeKind`) and forwards
 *   `ExtHostNotebookDocuments$acceptModelChanged` with converted raw events;
 *   Cocoon's `Reverse` override revives kind-1 `ModelChange` cell-output
 *   `valueBytes` into `VSBuffer` while kinds 8/9 stay covered by the notebook
 *   normalizer.
 * - Notebook cell status bar items: Cocoon releases them through
 *   `ExtHostNotebook$releaseNotebookCellStatusBarItems` keyed by `cacheId`.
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

const Notebooks = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallNotebooks.ts",
);

const MainThreadNotebooks = Read(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/MainThread/MainThreadNotebooks.rs",
);

const Reverse = Read("Element/Cocoon/Source/Protocol/Reverse.ts");

describe("Sky notebook bridge wiring", () => {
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
			"NormalizeNotebookChangeEvents",

			"NotebookDocumentChangeRoute",

			'"ExtHostNotebookDocuments$acceptModelChanged"',

			"NormalizeNotebookItem(Item)",

			"WrapSerializable({",

			"VersionId",

			"NewMetadata",
		]) {
			expect(Reverse, Token).toContain(Token);
		}
	});

	it("notebook kernels register, select, execute and cancel", () => {
		for (const Marker of [
			'"sky://notebook/kernel-registered"',

			'"sky://notebook/kernel-updated"',

			'"sky://notebook/kernel-removed"',

			'"sky://notebook/kernel-affinity"',

			"const NotebookKernels = new Map<string, NotebookKernelMirror>();",

			"Service.registerKernel(Built.kernel)",

			'await CocoonRequest("ExtHostNotebookKernels$cancelCells", [',

			'await CocoonRequest("ExtHostNotebookKernels$executeCells", [',

			'"ExtHostNotebookKernels$acceptNotebookAssociation"',

			"const KernelService = (): any =>",

			"updateKernelNotebookAffinity",
		]) {
			expect(Notebooks, Marker).toContain(Marker);
		}

		for (const Marker of [
			"SkyEvent::Enum::NotebookKernelRegistered.AsStr(),",

			"SkyEvent::Enum::NotebookKernelUpdated",

			"SkyEvent::Enum::NotebookKernelRemoved.AsStr(),",

			"SkyEvent::Enum::NotebookKernelAffinity",
		]) {
			expect(MainThreadNotebooks, Marker).toContain(Marker);
		}
	});

	it("notebook cell edits forward and kind-1 outputs revive", () => {
		for (const Marker of [
			"const NotebookCellsChangeKind = {",

			"ModelChange: 1,",

			"const BindNotebookModels = (): void => {",

			"BindNotebookModels();",

			"const OnNotebookModelContentChanged = (",

			"const SendNotebookModelChanged = (",

			"const ConvertNotebookRawEvents = (",

			'"ExtHostNotebookDocuments$acceptModelChanged",',

			'"ExtHostNotebookDocuments$acceptDirtyStateChanged",',

			'"ExtHostNotebookDocuments$acceptModelSaved",',

			"const ApplyNotebookOutputEvents = (Uri: unknown, RawEvents: any[]): boolean => {",

			"Model.applyEdits(Edits, true, undefined, () => undefined, undefined, false);",
		]) {
			expect(Notebooks, Marker).toContain(Marker);
		}

		for (const Marker of [
			"// ===== Notebook ModelChange cell-output buffer revival (append-only) =====",

			"async function NormalizeNotebookModelChangeEvents(",

			"Event.kind !== 1",

			"await NormalizeNotebookItem(Item)",

			"NotebookModelChangeRoute",

			'"ExtHostNotebookDocuments$acceptModelChanged":',
		]) {
			expect(Reverse, Marker).toContain(Marker);
		}
	});

	it("notebook cell status bar items are released", () => {
		for (const Marker of [
			'"ExtHostNotebook$releaseNotebookCellStatusBarItems"',

			'get("cacheId")',

			"json!([CacheId]),",
		]) {
			expect(MainThreadNotebooks, Marker).toContain(Marker);
		}
	});
});
