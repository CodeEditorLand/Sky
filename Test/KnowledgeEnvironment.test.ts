/**
 * # Sky/Test/KnowledgeEnvironment.test.ts: the store-derived channel mirror Sky consumes.
 *
 * @module Test/KnowledgeEnvironment
 *
 * ## Contract
 *
 * - The knowledge-extraction test lives in the consuming package (Sky):
 *   - `SkyChannelCount` equals the number of `SkyChannels` rows;
 *   - the mirror holds 193 rows: the 182 `SkyEvent` wires plus eleven
 *     non-`SkyEvent` rows — the two language rows
 *     (`sky://language/computeFullSyntaxHighlighting`,
 *     `sky://language/tokensAtPosition`), the six `sky://chat/*` rows emitted
 *     by `MainThreadChat` and listened by Sky's `InstallChatAgents` bridge,
 *     the `sky://tunnel/provider-changed` row emitted by `MainThreadServices`
 *     and listened by `InstallTunnelForwarding`, and the two unlistened
 *     emit-diagnostic test channels (`sky://test/emit-failure-diagnostics`,
 *     `sky://test/emit-success-diagnostics`) — including the nine `sky://notebook/*` rows
 *     (five earlier rows plus the four kernel rows
 *     `sky://notebook/kernel-registered`, `sky://notebook/kernel-updated`,
 *     `sky://notebook/kernel-removed` and `sky://notebook/kernel-affinity`),
 *     the nine editor-inset and AI-settings-search rows, the two
 *     quick-input hide rows (`sky://quickpick/hide`,
 *     `sky://input-box/hide`) and the two tab-close rows
 *     (`sky://editor/tab-close`, `sky://editor/tab-group-close`), all emitted
 *     by Mountain and listened from Sky;
 *   - both `SkyEvent` mirrors (Common Rust and Wind TypeScript) hold 182 wires;
 *   - the two dead task channels (`sky://task/execute`,
 *     `sky://task/terminate`) and the two dead terminal channels
 *     (`sky://terminal/closed`, `sky://terminal/opened`) are absent from the
 *     mirror and both wire tables.
 *   - Common's `Channel` registry holds 586 entries (582 colon wires),
 *     including the `model:revert` / `model:setEncoding` /
 *     `model:setReadonly` wires;
 *   - every `Name` starts with `sky://`, is unique and the list is sorted;
 *   - every `EmittedFrom` path resolves to a real file under the Land root
 *     (the provenance of the mirror);
 *   - every row carries a boolean `ListenedFromSky` and an `EmittedFrom` array.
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

/** The Track domain tree prefix for one split domain. */
const TrackTree = (Tree: string): string =>
	`Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/${Tree}`;

/** Whether a generated emitter path names the flat domain file or a leaf under it. */
const InTree = (Path: string, Tree: string): boolean =>
	Path === `${Tree}.rs` || Path.startsWith(`${Tree}/`);

describe("knowledge extraction environment (Sky)", () => {
	it("channel mirror count matches its rows", () => {
		expect(SkyChannels.length).toBe(SkyChannelCount);

		expect(SkyChannels.length).toBe(193);

		expect(SkyChannelCount).toBe(193);

		expect(SkyChannels.length).toBeGreaterThan(50);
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

	it("includes the chat-agent and tunnel-provider rows", () => {
		const ChatRows = SkyChannels.filter((Each) =>
			Each.Name.startsWith("sky://chat/"),
		);

		expect(ChatRows.map((Each) => Each.Name)).toEqual([
			"sky://chat/agent-registered",

			"sky://chat/agent-unregistered",

			"sky://chat/agent-updated",

			"sky://chat/anchor-resolve",

			"sky://chat/progress",

			"sky://chat/progress-complete",
		]);

		const MainThreadChat = TrackTree("MainThread/MainThreadChat");

		const MainThreadRoot = `${TrackTree("MainThread")}/CreateEffect.rs`;

		for (const Each of ChatRows) {
			expect(Each.ListenedFromSky, Each.Name).toBe(true);

			expect(Each.EmittedFrom, Each.Name).toEqual([
				`${MainThreadChat}/CreateEffect.rs`,

				MainThreadRoot,
			]);

			for (const Mirror of [CommonSkyEvent, WindSkyEvent]) {
				expect(Mirror, Each.Name).not.toContain(`"${Each.Name}"`);
			}
		}

		const Tunnel = SkyChannels.filter(
			(Each) => Each.Name === "sky://tunnel/provider-changed",
		);

		expect(Tunnel.length).toBe(1);

		expect(Tunnel[0].ListenedFromSky).toBe(true);

		expect(Tunnel[0].EmittedFrom).toEqual([
			"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/MainThread/MainThreadServices/CreateEffect.rs",

			MainThreadRoot,
		]);

		for (const Mirror of [CommonSkyEvent, WindSkyEvent]) {
			expect(Mirror).not.toContain('"sky://tunnel/provider-changed"');
		}
	});

	it("includes the notebook sky:// rows", () => {
		const Notebook = SkyChannels.filter((Each) =>
			Each.Name.startsWith("sky://notebook/"),
		);

		expect(Notebook.map((Each) => Each.Name)).toEqual([
			"sky://notebook/cell-status-bar",

			"sky://notebook/closed",

			"sky://notebook/document-changed",

			"sky://notebook/editor-properties-changed",

			"sky://notebook/kernel-affinity",

			"sky://notebook/kernel-registered",

			"sky://notebook/kernel-removed",

			"sky://notebook/kernel-updated",

			"sky://notebook/opened",
		]);

		const MainThread = TrackTree("MainThread/MainThreadNotebooks");

		const MainThreadRoot = `${TrackTree("MainThread")}/CreateEffect.rs`;

		for (const Each of Notebook) {
			expect(Each.ListenedFromSky).toBe(true);

			expect(
				Each.EmittedFrom.some((Path) => InTree(Path, MainThread)),
			).toBe(true);

			expect(
				Each.EmittedFrom.every(
					(Path) =>
						InTree(Path, MainThread) ||
						Path === MainThreadRoot ||
						Path.endsWith("/MountainIPCInvoke.rs") ||
						Path ===
							"Element/Mountain/Configuration/Source/Environment/Core/NotebookProvider.rs",
				),
			).toBe(true);
		}

		const Opened =
			Notebook.find((Each) => Each.Name === "sky://notebook/opened")

				?.EmittedFrom ?? [];

		expect(Opened[0]).toBe(
			"Element/Mountain/Configuration/Source/Environment/Core/NotebookProvider.rs",
		);

		expect(
			Opened.slice(1).every(
				(Path) => InTree(Path, MainThread) || Path === MainThreadRoot,
			),
		).toBe(true);

		for (const Mirror of [CommonSkyEvent, WindSkyEvent]) {
			expect(Mirror).toContain("NotebookDocumentChanged");

			expect(Mirror).toContain('"sky://notebook/document-changed"');

			expect(Mirror).toContain("NotebookEditorPropertiesChanged");

			expect(Mirror).toContain(
				'"sky://notebook/editor-properties-changed"',
			);

			for (const Kernel of [
				"NotebookKernelRegistered",

				"NotebookKernelUpdated",

				"NotebookKernelRemoved",

				"NotebookKernelAffinity",
			]) {
				expect(Mirror).toContain(Kernel);
			}

			expect(Mirror).toContain('"sky://notebook/kernel-registered"');

			expect(Mirror).toContain('"sky://notebook/kernel-updated"');

			expect(Mirror).toContain('"sky://notebook/kernel-removed"');

			expect(Mirror).toContain('"sky://notebook/kernel-affinity"');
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

			const Emitter = Each.Name.startsWith("sky://editor/inset-")

				? TrackTree("MainThread/MainThreadEditors")

				: TrackTree("MainThread/MainThreadLanguageModels");

			expect(Each.EmittedFrom.some((Path) => InTree(Path, Emitter))).toBe(
				true,
			);

			expect(
				Each.EmittedFrom.every(
					(Path) =>
						InTree(Path, Emitter) ||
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

		const MainThreadEditors = TrackTree("MainThread/MainThreadEditors");

		for (const Each of EditorTabCloseRows) {
			expect(Each.ListenedFromSky).toBe(true);

			expect(
				Each.EmittedFrom.some((Path) =>
					InTree(Path, MainThreadEditors),
				),
			).toBe(true);

			expect(
				Each.EmittedFrom.every(
					(Path) =>
						InTree(Path, MainThreadEditors) ||
						Path === `${TrackTree("MainThread")}/CreateEffect.rs`,
				),
			).toBe(true);
		}

		for (const Mirror of [CommonSkyEvent, WindSkyEvent]) {
			expect(Mirror).toContain("EditorTabClose");

			expect(Mirror).toContain('"sky://editor/tab-close"');

			expect(Mirror).toContain("EditorTabGroupClose");

			expect(Mirror).toContain('"sky://editor/tab-group-close"');
		}
	});

	it("both SkyEvent mirrors hold 182 wires", () => {
		const CommonWires = CommonSkyEvent.match(/=>\s*"sky:\/\/[^"]+"/g) ?? [];

		const WindWires = WindSkyEvent.match(/:\s*"sky:\/\/[^"]+"/g) ?? [];

		expect(CommonWires.length).toBe(182);

		expect(WindWires.length).toBe(182);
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

	it("Common's Channel registry holds 586 entries and 582 colon wires", () => {
		const Rows = CommonChannel.match(/=>\s*"[^"]+"/g) ?? [];

		const Colon = CommonChannel.match(/=>\s*"[^"]*:[^"]*"/g) ?? [];

		expect(Rows.length).toBe(586);

		expect(Colon.length).toBe(582);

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
