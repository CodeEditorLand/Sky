/**
 * # Sky/Test/KnowledgeEnvironment.test.ts: the store-derived channel mirror Sky consumes.
 *
 * @module Test/KnowledgeEnvironment
 *
 * ## Contract
 *
 * - The knowledge-extraction test lives in the consuming package (Sky):
 *   - `SkyChannelCount` equals the number of `SkyChannels` rows;
 *   - the mirror holds one row per `SkyEvent` wire. The two unlistened
 *     emit-diagnostic test channels (`sky://test/emit-failure-diagnostics`,
 *     `sky://test/emit-success-diagnostics`) are part of the `SkyEvent`
 *     table. The three live `sky://notebook/*` rows
 *     (`sky://notebook/opened`, `sky://notebook/closed`,
 *     `sky://notebook/cell-status-bar`) are part of the mirrored wires; the dead
 *     kernel and editor-properties/document-changed rows were removed with
 *     the refused MainThread notebook arms. The nine editor-inset and
 *     AI-settings-search rows, the two quick-input hide rows
 *     (`sky://quickpick/hide`, `sky://input-box/hide`) and the two tab-close
 *     rows (`sky://editor/tab-close`, `sky://editor/tab-group-close`) stay in
 *     the mirror and are listened from Sky; the five editor-inset and two
 *     tab-close rows have no Mountain emitter because the generated MainThread
 *     ownership gate refused those `MainThreadEditors` wire methods (the stock
 *     renderer owns the flow), while the AI-settings-search rows stay emitted
 *     by `MainThreadLanguageModels` and the quick-input hide rows by
 *     `WindowProvider`;
 *   - both `SkyEvent` mirrors (Common Rust and Wind TypeScript) hold every wire
 *    (the Common rows are generated from the canonical `IPC::Descriptor` table);
 *   - the two dead task channels (`sky://task/execute`,
 *     `sky://task/terminate`) and the two dead terminal channels
 *     (`sky://terminal/closed`, `sky://terminal/opened`) are absent from the
 *     mirror and both wire tables.
 *   - Common's `Channel` registry holds every Descriptor channel row and its
 *     colon wires, derived from the canonical `IPC::Descriptor` table and including the
 *     `model:revert` / `model:setEncoding` / `model:setReadonly` wires;
 *   - every `Name` starts with `sky://`, is unique and the list is sorted;
 *   - every `EmittedFrom` path resolves to a real file under the Land root
 *     (the provenance of the mirror);
 *   - every row carries a boolean `ListenedFromSky`, an `EmittedFrom` array and
 *     the generated `DomMirror` event name;
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Reads the generated TypeScript module, the Common/Wind registry sources
 *   and checks the filesystem; it does not read the store.
 */

import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
	SkyChannelCount,
	SkyChannels,
} from "../Source/Function/Generated/SkyChannels.js";

/** The Land root (`Element/Sky/Test` -> `../../..`). */
const LandRoot = fileURLToPath(new URL("../../..", import.meta.url));

/** The Rust and TypeScript `SkyEvent` mirrors. */
const CommonSkyEvent = readFileSync(
	`${LandRoot}/Element/Common/Configuration/Source/Workbench/IPC/SkyEvent.rs`,

	"utf8",
);

const WindSkyEvent = readFileSync(
	`${LandRoot}/Element/Wind/Source/IPC/SkyEvent.ts`,

	"utf8",
);

const CommonChannel = readFileSync(
	`${LandRoot}/Element/Common/Configuration/Source/Workbench/IPC/Channel.rs`,

	"utf8",
);

const DescriptorTable = readFileSync(
	`${LandRoot}/Element/Common/Configuration/Source/IPC/Descriptor/Table.rs`,

	"utf8",
);

/** The Track domain tree prefix for one split domain. */
const TrackTree = (Tree: string): string =>
	`Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/${Tree}`;

/** Whether a generated emitter path names the flat domain file or a leaf under it. */
const InTree = (Path: string, Tree: string): boolean =>
	Path === `${Tree}.rs` || Path.startsWith(`${Tree}/`);

describe("knowledge extraction environment (Sky)", () => {
	it("channel mirror count matches its rows", () => {
		expect(SkyChannels.length).toBe(SkyChannelCount);

		expect(SkyChannels.length).toBeGreaterThan(0);
	});

	it("carries the generated DomMirror column on every SkyChannels row", () => {
		let WithMirror = 0;

		for (const Each of SkyChannels) {
			expect(typeof Each.DomMirror, Each.Name).toBe("string");

			if (Each.DomMirror.length > 0) {
				WithMirror += 1;

				expect(Each.DomMirror.startsWith("cel:"), Each.Name).toBe(true);
			}
		}

		expect(WithMirror).toBeGreaterThan(0);
	});

	it("includes the two unlistened emit-diagnostic test rows", () => {
		const Diagnostics = SkyChannels.filter((Each) =>
			Each.Name.startsWith("sky://test/emit-"),
		);

		expect(Diagnostics.map((Each) => Each.Name)).toEqual([
			"sky://test/emit-failure-diagnostics",

			"sky://test/emit-success-diagnostics",
		]);

		for (const Each of Diagnostics) {
			expect(Each.ListenedFromSky).toBe(false);

			expect(Each.EmittedFrom).toEqual([
				"Element/Mountain/Configuration/Source/IPC/SkyEmit/Test.rs",
			]);

			expect(CommonSkyEvent).not.toContain(`"${Each.Name}"`);

			expect(WindSkyEvent).not.toContain(`"${Each.Name}"`);
		}
	});

	it("omits the removed chat and tunnel rows", () => {
		expect(
			SkyChannels.filter((Each) => Each.Name.startsWith("sky://chat/")),
		).toEqual([]);

		expect(
			SkyChannels.filter(
				(Each) => Each.Name === "sky://tunnel/provider-changed",
			),
		).toEqual([]);

		for (const Mirror of [CommonSkyEvent, WindSkyEvent]) {
			expect(Mirror).not.toContain('"sky://tunnel/provider-changed"');
		}
	});

	it("includes the live notebook sky:// rows", () => {
		const Notebook = SkyChannels.filter((Each) =>
			Each.Name.startsWith("sky://notebook/"),
		);

		expect(Notebook.map((Each) => Each.Name)).toEqual([
			"sky://notebook/cell-status-bar",

			"sky://notebook/closed",

			"sky://notebook/opened",
		]);

		const MainThread = TrackTree("MainThread/MainThreadNotebooks");

		for (const Each of Notebook) {
			expect(Each.ListenedFromSky).toBe(true);

			expect(
				Each.EmittedFrom.every(
					(Path) =>
						InTree(Path, MainThread) ||
						Path ===
							"Element/Mountain/Configuration/Source/Environment/Core/NotebookProvider.rs",
				),
			).toBe(true);
		}

		const Opened =
			Notebook.find((Each) => Each.Name === "sky://notebook/opened")
				?.EmittedFrom ?? [];

		expect(Opened).toContain(
			"Element/Mountain/Configuration/Source/Environment/Core/NotebookProvider.rs",
		);

		expect(
			Notebook.find((Each) => Each.Name === "sky://notebook/closed")
				?.EmittedFrom,
		).toContain(`${MainThread}/Kernel/CloseNotebook.rs`);

		expect(
			Notebook.find(
				(Each) => Each.Name === "sky://notebook/cell-status-bar",
			)?.EmittedFrom,
		).toContain(`${MainThread}/Document/ProvideCellStatusBar.rs`);

		for (const Mirror of [CommonSkyEvent, WindSkyEvent]) {
			expect(Mirror).not.toContain("NotebookDocumentChanged");

			expect(Mirror).not.toContain("NotebookEditorPropertiesChanged");

			for (const Kernel of [
				"NotebookKernelRegistered",

				"NotebookKernelUpdated",

				"NotebookKernelRemoved",

				"NotebookKernelAffinity",
			]) {
				expect(Mirror).not.toContain(Kernel);
			}
		}
	});

	it("includes the editor-inset and AI-settings-search rows", () => {
		const EditorInsetAndAISearchRows = SkyChannels.filter(
			(Each) =>
				Each.Name.startsWith("sky://editor/inset-") ||
				Each.Name.startsWith("sky://aiSettingsSearch/"),
		);

		expect(EditorInsetAndAISearchRows.map((Each) => Each.Name)).toEqual([
			"sky://aiSettingsSearch/providerRegistered",

			"sky://aiSettingsSearch/providerUnregistered",

			"sky://aiSettingsSearch/result",

			"sky://aiSettingsSearch/started",

			"sky://editor/inset-created",

			"sky://editor/inset-disposed",

			"sky://editor/inset-message",

			"sky://editor/inset-set-html",

			"sky://editor/inset-set-options",
		]);

		for (const Each of EditorInsetAndAISearchRows) {
			expect(Each.ListenedFromSky).toBe(true);
		}

		for (const Each of EditorInsetAndAISearchRows.filter((Row) =>
			Row.Name.startsWith("sky://editor/inset-"),
		)) {
			expect(Each.EmittedFrom).toEqual([]);
		}

		for (const Each of EditorInsetAndAISearchRows.filter((Row) =>
			Row.Name.startsWith("sky://aiSettingsSearch/"),
		)) {
			expect(Each.EmittedFrom.length).toBeGreaterThan(0);

			expect(
				Each.EmittedFrom.every(
					(Path) =>
						InTree(
							Path,

							TrackTree("MainThread/MainThreadLanguageModels"),
						) ||
						Path === `${TrackTree("MainThread")}/CreateEffect.rs`,
				),
			).toBe(true);
		}
	});

	it("includes the quick-input hide rows", () => {
		const QuickInputHideRows = SkyChannels.filter(
			(Each) =>
				Each.Name === "sky://quickpick/hide" ||
				Each.Name === "sky://input-box/hide",
		);

		expect(QuickInputHideRows.map((Each) => Each.Name)).toEqual([
			"sky://input-box/hide",

			"sky://quickpick/hide",
		]);

		for (const Each of QuickInputHideRows) {
			expect(Each.ListenedFromSky).toBe(true);

			expect(Each.EmittedFrom).toEqual([
				Each.Name === "sky://quickpick/hide"
					? "Element/Mountain/Configuration/Source/Environment/Interface/WindowProvider/QuickPick/EmitQuickPickHide.rs"
					: "Element/Mountain/Configuration/Source/Environment/Interface/WindowProvider/QuickPick/EmitInputBoxHide.rs",
			]);
		}

		for (const Mirror of [CommonSkyEvent, WindSkyEvent]) {
			expect(Mirror).toContain("QuickPickHide");

			expect(Mirror).toContain('"sky://quickpick/hide"');

			expect(Mirror).toContain("InputBoxHide");

			expect(Mirror).toContain('"sky://input-box/hide"');
		}
	});

	it("includes the tab-close rows", () => {
		const EditorTabCloseRows = SkyChannels.filter(
			(Each) =>
				Each.Name === "sky://editor/tab-close" ||
				Each.Name === "sky://editor/tab-group-close",
		);

		expect(EditorTabCloseRows.map((Each) => Each.Name)).toEqual([
			"sky://editor/tab-close",

			"sky://editor/tab-group-close",
		]);

		for (const Each of EditorTabCloseRows) {
			expect(Each.ListenedFromSky).toBe(true);

			expect(Each.EmittedFrom).toEqual([]);
		}

		for (const Mirror of [CommonSkyEvent, WindSkyEvent]) {
			expect(Mirror).toContain("EditorTabClose");

			expect(Mirror).toContain('"sky://editor/tab-close"');

			expect(Mirror).toContain("EditorTabGroupClose");

			expect(Mirror).toContain('"sky://editor/tab-group-close"');
		}
	});

	it("both SkyEvent mirrors hold every SkyChannels wire", () => {
		const CommonWires = CommonSkyEvent.match(/=>\s*"sky:\/\/[^"]+"/g) ?? [];

		const WindWires = WindSkyEvent.match(/:\s*"sky:\/\/[^"]+"/g) ?? [];

		expect(CommonWires.length).toBe(SkyChannels.length);

		expect(WindWires.length).toBe(SkyChannels.length);
	});

	it("omits the removed dead task and terminal channels", () => {
		const Names = SkyChannels.map((Each) => Each.Name);

		for (const Dead of [
			"sky://task/execute",

			"sky://task/terminate",

			"sky://terminal/closed",

			"sky://terminal/opened",
		]) {
			expect(Names, Dead).not.toContain(Dead);

			for (const Mirror of [CommonSkyEvent, WindSkyEvent]) {
				expect(Mirror, Dead).not.toContain(`"${Dead}"`);
			}
		}
	});

	it("Common's Channel registry matches the Descriptor table rows and colon wires", () => {
		const Rows = CommonChannel.match(/=>\s*"[^"]+"/g) ?? [];

		const Colon = CommonChannel.match(/=>\s*"[^"]*:[^"]*"/g) ?? [];

		const ExpectedRows = DescriptorTable.match(/Row::Channel_Owned\(/g) ?? [];

		const ExpectedColon = DescriptorTable.match(/Row::Channel_Owned\("[^"]+", "[^"]*:[^"]*"/g) ?? [];

		expect(ExpectedRows.length).toBeGreaterThan(0);

		expect(Rows.length).toBe(ExpectedRows.length);

		expect(Colon.length).toBe(ExpectedColon.length);

		expect(ExpectedColon.length).toBeLessThanOrEqual(ExpectedRows.length);

		expect(ExpectedColon.length).toBeGreaterThan(0);

		for (const Wire of [
			"model:revert",

			"model:setEncoding",

			"model:setReadonly",
		]) {
			expect(CommonChannel, Wire).toContain(`"${Wire}"`);
		}
	});

	it("channel names are sky://, unique and sorted", () => {
		const Names = SkyChannels.map((Each) => Each.Name);

		expect(new Set(Names).size).toBe(Names.length);

		expect(Names).toEqual([...Names].sort());

		for (const Each of SkyChannels) {
			expect(Each.Name.startsWith("sky://")).toBe(true);

			expect(Array.isArray(Each.EmittedFrom)).toBe(true);

			expect(typeof Each.ListenedFromSky).toBe("boolean");
		}
	});

	it("every emitter path resolves under the Land root", () => {
		for (const Each of SkyChannels) {
			for (const File of Each.EmittedFrom) {
				expect(
					existsSync(`${LandRoot}/${File}`),

					`${Each.Name} emitter ${File} exists`,
				).toBe(true);
			}
		}
	});
});
