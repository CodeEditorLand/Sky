/**
 * # Sky/Test/EditorBridge.test.ts: behavior tests for the editor bridge installers.
 *
 * @module Test/EditorBridge
 *
 * ## Contract
 *
 * - `InstallEditorOperations` registers `sky://editor/tab-close` and
 *   `sky://editor/tab-group-close`, resolves tabs/groups against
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
 * - Mountain's `MainThreadEditors` emits the tab-close payloads, `DispatchMatch`
 *   preserves `Tab.input`, Cocoon's `EditorFlow` normalizes the tab input
 *   descriptor, and Mountain's `WindowUI`/`ShowTextDocument` RPC mirror the
 *   show-text-document normalization (cross-package source contract checks;
 *   Mountain and Cocoon are not executed from Sky's test runner).
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Fake editor groups expose only the close/count surface the installer
 *   reads; the real workbench editor part is not executed.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it, vi } from "vitest";

import InstallEditorAndOutput from "../Source/Function/Sky/Bridge/InstallEditorAndOutput.js";

import InstallEditorOperations from "../Source/Function/Sky/Bridge/InstallEditorOperations.js";

import {
	CreateFakeBridge,
	CreateFakeURI,
	Flush,
	InstallFakeDOM,
	InstallFakeServices,
} from "./FakeBridge.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(LandRoot, Relative), "utf8");

/** Reads `<Relative>.rs` plus every `.rs` file under `<Relative>/` in sorted order. */
const ReadTree = (Relative: string): string => {

	const Files: string[] = [];

	const File = path.join(LandRoot, `${Relative}.rs`);

	if (fs.existsSync(File)) {
		Files.push(File);
	}

	const Tree = path.join(LandRoot, Relative);

	if (fs.existsSync(Tree) && fs.statSync(Tree).isDirectory()) {
		const Walk = (Dir: string): void => {
			for (const Entry of fs.readdirSync(Dir, { withFileTypes: true })) {
				const At = path.join(Dir, Entry.name);

				if (Entry.isDirectory()) {
					Walk(At);
				} else if (Entry.isFile() && Entry.name.endsWith(".rs")) {
					Files.push(At);
				}
			}
		};

		Walk(Tree);
	}

	Files.sort();

	return Files.map((At) => fs.readFileSync(At, "utf8")).join("\n");
};

const MainThreadEditors = ReadTree(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/MainThread/MainThreadEditors",
);

const DispatchMatch = [
	Read(
		"Element/Mountain/Configuration/Source/IPC/WindServiceHandlers/DispatchMatch/Tab/TabSnapshot.rs",
	),

	Read(
		"Element/Mountain/Configuration/Source/IPC/WindServiceHandlers/DispatchMatch/Tab/TabSnapshotDTO.rs",
	),

	Read(
		"Element/Mountain/Configuration/Source/IPC/WindServiceHandlers/DispatchMatch/Tab/NormalizeSkyTabGroups.rs",
	),

	Read(
		"Element/Mountain/Configuration/Source/IPC/WindServiceHandlers/DispatchMatch/Tab/TabStateEntry.rs",
	),

	Read(
		"Element/Mountain/Configuration/Source/IPC/WindServiceHandlers/DispatchMatch/Test.rs",
	),
].join("\n");

const EditorFlow = [
	Read(
		"Element/Cocoon/Source/Protocol/EditorFlow/State/Value/TabInputKind.ts",
	),

	Read(
		"Element/Cocoon/Source/Protocol/EditorFlow/Normalize/Tab/Function/NormalizeTabInput.ts",
	),

	Read(
		"Element/Cocoon/Source/Protocol/EditorFlow/Normalize/Tab/Function/NormalizeTabDTO.ts",
	),
].join("\n");

const WindowUI = ReadTree(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/WindowUI",
);

const ShowTextDocumentRPC = [
	Read(
		"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Handler/Live/Window/Document/ShowTextDocument.rs",
	),

	Read(
		"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Handler/Live/Window/Document/ShowTextDocument/ViewColumnOf.rs",
	),
].join("\n");

describe("editor tab close behavior", () => {
	it("closes requested tabs through EditorGroups.closeEditors and removes emptied groups", async () => {
		InstallFakeDOM();

		const Editor = {
			editorId: "e1",

			resource: { toString: () => "file:///a.ts" },

			typeId: "text",
		};

		const Group: any = {
			closeAllEditors: vi.fn(async () => {
				Group.count = 0;

				return true;
			}),

			closeEditors: vi.fn(async () => true),

			count: 1,

			editors: [Editor],

			id: 1,
		};

		const EditorGroups = {
			getGroup: vi.fn((ID: number) => (ID === 1 ? Group : undefined)),

			groups: [Group],

			removeGroup: vi.fn(),
		};

		const Services: Record<string, unknown> = { EditorGroups };

		InstallFakeServices(Services);

		const Bridge = CreateFakeBridge();

		await InstallEditorOperations({
			GetServices: () => Services,

			Invoke: vi.fn(async () => undefined),

			Register: Bridge.Register,
		});

		await Bridge.Emit("sky://editor/tab-close", {
			preserveFocus: true,

			tabIDs: ["1~e1-text-file:///a.ts"],
		});

		expect(Group.closeEditors).toHaveBeenCalledWith([Editor], {
			preserveFocus: true,
		});

		await Bridge.Emit("sky://editor/tab-close", {
			preserveFocus: false,

			tabs: [
				{
					groupId: 1,

					id: "1~e1-text-file:///a.ts",

					index: 0,

					uri: "file:///a.ts",
				},
			],
		});

		expect(Group.closeEditors).toHaveBeenLastCalledWith([Editor], {
			preserveFocus: false,
		});

		await Bridge.Emit("sky://editor/tab-group-close", {
			groupIDs: ["1"],

			preserveFocus: true,
		});

		expect(Group.closeAllEditors).toHaveBeenCalledTimes(1);

		Group.count = 0;

		await Flush();

		expect(EditorGroups.removeGroup).toHaveBeenCalledWith(Group);

		Group.count = 0;

		await Bridge.Emit("sky://editor/tab-group-close", {
			groups: [{ id: "1" }],
		});

		expect(Group.closeAllEditors).toHaveBeenCalledTimes(2);
	});
});

describe("editor open/show behavior", () => {
	const BuildInstall = async (
		ExtraServices: Record<string, unknown> = {},
	) => {
		InstallFakeDOM();

		InstallFakeServices({
			EditorGroups: {
				groups: [
					{
						editors: [
							{
								editorId: "e1",

								resource: { toString: () => "file:///a.ts" },

								typeId: "text",
							},
						],
						id: 1,
					},
				],
			},

			URI: CreateFakeURI(),

			...ExtraServices,
		} satisfies Record<string, unknown>);

		const URI = CreateFakeURI();

		const Workbench = {
			commands: { executeCommand: vi.fn(async () => true) },

			env: { openUri: vi.fn(async () => true) },
		};

		const Bridge = CreateFakeBridge();

		const Invoke = vi.fn(async () => true);

		const ResolveUIRequest = vi.fn();

		const OutputChannels = new Map<string, string[]>();

		await InstallEditorAndOutput({
			BuildOpenArg: (Source: any) => {
				const Base =
					typeof Source === "string" ? URI.parse(Source) : Source;

				return {
					...Base,

					toString: () => Base?.toString?.() ?? "file:///a.ts",
				};
			},

			GetOrCreateChannel: (ID: string) => {
				if (!OutputChannels.has(ID)) OutputChannels.set(ID, []);

				return OutputChannels.get(ID)!;
			},

			GetWorkbench: () => Workbench as any,

			Invoke,

			OutputChannels,

			Register: Bridge.Register,

			ResolveUIRequest,
		});

		return { Bridge, Invoke, ResolveUIRequest, Workbench };
	};

	/** Builds a fake Monaco text model whose URI string is percent-encoded like upstream `URI.toString()`. */
	const CreateModel = (URIText: string, Path: string, VersionID = 1) => {
		const ModelURI: any = {
			authority: "",

			fragment: "",

			fsPath: Path.replace(/^\//, "").replace(/\//g, "\\"),

			path: Path,

			query: "",

			scheme: "file",

			toString: () => URIText,

			with: (Change: any) => ({ ...ModelURI, ...Change }),
		};

		return {
			applyEdits: vi.fn(),

			getVersionId: vi.fn(() => VersionID),

			uri: ModelURI,
		};
	};

	it("routes external EditorOpenDocument schemes to nativeHost:openExternal without an editor tab", async () => {
		const { Bridge, Invoke, ResolveUIRequest, Workbench } =
			await BuildInstall();

		await Bridge.Emit("sky://editor/openDocument", {
			Payload: { uri: "https://example.com/page" },

			RequestIdentifier: "open-external",
		});

		expect(Invoke).toHaveBeenCalledWith("MountainIPCInvoke", {
			method: "nativeHost:openExternal",

			params: ["https://example.com/page"],
		});

		expect(ResolveUIRequest).toHaveBeenCalledWith("open-external", true);

		expect(Workbench.commands.executeCommand).not.toHaveBeenCalled();
	});

	it("opens a file through _workbench.open with the 0-based group column", async () => {
		const { Bridge, Invoke, ResolveUIRequest, Workbench } =
			await BuildInstall();

		await Bridge.Emit("sky://editor/openDocument", {
			Payload: { uri: "file:///a.ts", viewColumn: 2 },

			RequestIdentifier: "open-file",
		});

		expect(Workbench.commands.executeCommand).toHaveBeenCalledWith(
			"_workbench.open",

			expect.objectContaining({ path: "/a.ts" }),

			[1, { preserveFocus: false }],
		);

		expect(ResolveUIRequest).toHaveBeenCalledWith("open-file", true);

		expect(
			Invoke.mock.calls.some(
				([Command, Args]) =>
					Command === "MountainIPCInvoke" &&
					Args?.method === "nativeHost:openExternal",
			),
		).toBe(false);
	});

	it("applies mixed WorkspaceEdit text edits and file operations in ext-host order", async () => {
		const Order: string[] = [];

		const BulkEdit = {
			apply: vi.fn(async () => {
				Order.push("bulk");
			}),
		};

		const { Bridge, Invoke, ResolveUIRequest } = await BuildInstall({
			BulkEdit,
		});

		Invoke.mockImplementation(async (_Command: string, Args: any) => {
			if (Args?.method === "file:rename") Order.push("rename");

			return true;
		});

		await Bridge.Emit("sky://workspace/applyEdit", {
			Payload: {
				_edits: [
					{
						_type: 1,

						from: "file:///a.ts",

						to: "file:///b.ts",
					},

					{
						_type: 2,

						edit: {
							_newText: "new",

							_range: {
								_end: { _character: 0, _line: 0 },

								_start: { _character: 0, _line: 0 },
							},
						},

						uri: "file:///b.ts",
					},
				],
			},

			RequestIdentifier: "apply-mixed",
		});

		expect(Order).toEqual(["rename", "bulk"]);

		expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

		expect(Invoke).toHaveBeenCalledWith("MountainIPCInvoke", {
			method: "file:rename",

			params: ["file:///a.ts", "file:///b.ts", { overwrite: false }],
		});

		expect(ResolveUIRequest).toHaveBeenCalledWith("apply-mixed", true);
	});

	it("resolves false when a file operation in a mixed WorkspaceEdit fails", async () => {
		const BulkEdit = { apply: vi.fn(async () => {}) };

		const { Bridge, Invoke, ResolveUIRequest } = await BuildInstall({
			BulkEdit,
		});

		Invoke.mockImplementation(async (_Command: string, Args: any) => {
			if (Args?.method === "file:delete") {
				throw new Error("delete denied");
			}

			return true;
		});

		await Bridge.Emit("sky://workspace/applyEdit", {
			Payload: {
				_edits: [
					{
						_type: 2,

						edit: {
							_newText: "edited",

							_range: {
								_end: { _character: 0, _line: 0 },

								_start: { _character: 0, _line: 0 },
							},
						},

						uri: "file:///c.ts",
					},

					{ _type: 1, from: "file:///obsolete.ts" },
				],
			},

			RequestIdentifier: "apply-delete-fails",
		});

		expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

		expect(ResolveUIRequest).toHaveBeenCalledWith(
			"apply-delete-fails",

			false,
		);
	});

	it("converts grouped text edits into flat ResourceTextEdit entries for BulkEdit.apply", async () => {
		const Model = CreateModel(
			"file:///c%3A/Users/Nikola/Work/file.ts",

			"/c:/Users/Nikola/Work/file.ts",
		);

		const Captured: any[][] = [];

		const BulkEdit = {
			apply: vi.fn(async (Edits: any[]) => {
				Captured.push(Edits);

				return { ariaSummary: "", isApplied: true };
			}),
		};

		const { Bridge, ResolveUIRequest } = await BuildInstall({
			BulkEdit,

			Models: { getModel: vi.fn(), getModels: () => [Model] },
		});

		await Bridge.Emit("sky://workspace/applyEdit", {
			Payload: {
				edits: [
					{
						edits: [
							{
								newText: "hello",

								range: {
									end: { character: 0, line: 0 },

									start: { character: 0, line: 0 },
								},
							},
						],

						resource: "file:///c%3A/Users/Nikola/Work/file.ts",
					},
				],
			},

			RequestIdentifier: "apply-grouped",
		});

		expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

		expect(Captured[0]).toHaveLength(1);

		expect(Captured[0]![0].resource).toBe(Model.uri);

		expect(Captured[0]![0].textEdit).toEqual({
			range: {
				endColumn: 1,
				endLineNumber: 1,
				startColumn: 1,
				startLineNumber: 1,
			},

			text: "hello",
		});

		expect(Captured[0]![0]).not.toHaveProperty("edits");

		expect(ResolveUIRequest).toHaveBeenCalledWith("apply-grouped", true);
	});

	it("applies grouped edits for multiple resources through one BulkEdit.apply call", async () => {
		const ModelA = CreateModel(
			"file:///c%3A/Work/a.ts",

			"/c:/Work/a.ts",
		);

		const ModelB = CreateModel(
			"file:///d%3A/Work/b.ts",

			"/d:/Work/b.ts",
		);

		const Captured: any[][] = [];

		const BulkEdit = {
			apply: vi.fn(async (Edits: any[]) => {
				Captured.push(Edits);

				return { ariaSummary: "", isApplied: true };
			}),
		};

		const { Bridge } = await BuildInstall({
			BulkEdit,

			Models: { getModel: vi.fn(), getModels: () => [ModelA, ModelB] },
		});

		await Bridge.Emit("sky://editor/applyEdits", {
			edits: [
				{
					edits: [
						{
							newText: "A",

							range: {
								endColumn: 1,
								endLineNumber: 2,
								startColumn: 1,
								startLineNumber: 2,
							},

							text: "A",
						},
					],

					resource: {
						_path: "/c:/Work/a.ts",

						_scheme: "file",

						authority: "",

						path: "/c:/Work/a.ts",

						scheme: "file",
					},
				},

				{
					edits: [
						{
							range: {
								end: { character: 0, line: 0 },

								start: { character: 0, line: 0 },
							},

							text: "B",
						},
					],

					resource: "file:///d%3A/Work/b.ts",
				},
			],
		});

		expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

		expect(Captured[0]).toHaveLength(2);

		expect(Captured[0]![0].resource).toBe(ModelA.uri);

		expect(Captured[0]![0].textEdit).toEqual({
			range: {
				endColumn: 1,
				endLineNumber: 2,
				startColumn: 1,
				startLineNumber: 2,
			},

			text: "A",
		});

		expect(Captured[0]![1].resource).toBe(ModelB.uri);

		expect(Captured[0]![1].textEdit).toEqual({
			range: {
				endColumn: 1,
				endLineNumber: 1,
				startColumn: 1,
				startLineNumber: 1,
			},

			text: "B",
		});
	});

	it("converts extHostTypes _type:2 workspace edit entries into flat ResourceTextEdit entries", async () => {
		const Model = CreateModel(
			"file:///c%3A/Users/Nikola/Work/file.ts",

			"/c:/Users/Nikola/Work/file.ts",
		);

		const Captured: any[][] = [];

		const BulkEdit = {
			apply: vi.fn(async (Edits: any[]) => {
				Captured.push(Edits);

				return { ariaSummary: "", isApplied: true };
			}),
		};

		const { Bridge, ResolveUIRequest } = await BuildInstall({
			BulkEdit,

			Models: { getModel: vi.fn(), getModels: () => [Model] },
		});

		const Metadata = {
			description: "insert",

			label: "Insert probe",

			needsConfirmation: false,
		};

		await Bridge.Emit("sky://workspace/applyEdit", {
			Payload: {
				edits: [
					{
						_type: 2,

						edit: {
							_newText: "runtime-probe-applyEdit",

							_range: {
								_end: { _character: 0, _line: 0 },

								_start: { _character: 0, _line: 0 },
							},
						},

						metadata: Metadata,

						uri: {
							_path: "/c:/Users/Nikola/Work/file.ts",

							_scheme: "file",

							authority: "",

							path: "/c:/Users/Nikola/Work/file.ts",

							scheme: "file",
						},
					},
				],
			},

			RequestIdentifier: "apply-type-two",
		});

		expect(Captured[0]).toHaveLength(1);

		expect(Captured[0]![0].resource).toBe(Model.uri);

		expect(Captured[0]![0].textEdit).toEqual({
			range: {
				endColumn: 1,
				endLineNumber: 1,
				startColumn: 1,
				startLineNumber: 1,
			},

			text: "runtime-probe-applyEdit",
		});

		expect(Captured[0]![0].metadata).toBe(Metadata);

		expect(ResolveUIRequest).toHaveBeenCalledWith("apply-type-two", true);
	});

	it("preserves version ids and metadata on flat ResourceTextEdit entries", async () => {
		const Model = CreateModel(
			"file:///c%3A/Users/Nikola/Work/file.ts",

			"/c:/Users/Nikola/Work/file.ts",

			7,
		);

		const Captured: any[][] = [];

		const BulkEdit = {
			apply: vi.fn(async (Edits: any[]) => {
				Captured.push(Edits);

				return { ariaSummary: "", isApplied: true };
			}),
		};

		const { Bridge, ResolveUIRequest } = await BuildInstall({
			BulkEdit,

			Models: { getModel: vi.fn(), getModels: () => [Model] },
		});

		const Metadata = {
			description: "replace",

			label: "Edit file",

			needsConfirmation: false,
		};

		await Bridge.Emit("sky://workspace/applyEdit", {
			Payload: {
				edits: [
					{
						metadata: Metadata,

						resource: "file:///c%3A/Users/Nikola/Work/file.ts",

						textEdit: {
							range: {
								end: { character: 0, line: 0 },

								start: { character: 0, line: 0 },
							},

							text: "versioned",
						},

						versionId: 7,
					},
				],
			},

			RequestIdentifier: "apply-flat",
		});

		expect(Captured[0]).toHaveLength(1);

		expect(Captured[0]![0].resource).toBe(Model.uri);

		expect(Captured[0]![0].versionId).toBe(7);

		expect(Captured[0]![0].metadata).toBe(Metadata);

		expect(Captured[0]![0].textEdit).toEqual({
			range: {
				endColumn: 1,
				endLineNumber: 1,
				startColumn: 1,
				startLineNumber: 1,
			},

			text: "versioned",
		});

		expect(ResolveUIRequest).toHaveBeenCalledWith("apply-flat", true);
	});

	it("converts file edit entries into flat ResourceFileEdit shapes for BulkEdit.apply", async () => {
		const Captured: any[][] = [];

		const BulkEdit = {
			apply: vi.fn(async (Edits: any[]) => {
				Captured.push(Edits);

				return { ariaSummary: "", isApplied: true };
			}),
		};

		const { Bridge } = await BuildInstall({ BulkEdit });

		const Metadata = {
			description: "rename",

			label: "Rename file",

			needsConfirmation: false,
		};

		await Bridge.Emit("sky://editor/applyEdits", {
			edits: [
				{
					newResource: "file:///c%3A/Work/new.ts",

					options: { ignoreIfExists: true, overwrite: false },
				},

				{
					_type: 1,

					from: "file:///c%3A/Work/a.ts",

					metadata: Metadata,

					options: { overwrite: true },

					to: "file:///c%3A/Work/b.ts",
				},

				{
					newResource: "file:///c%3A/Work/copy.ts",

					oldResource: "file:///c%3A/Work/b.ts",

					options: { copy: true, overwrite: true },
				},

				{
					oldResource: "file:///c%3A/Work/old.ts",

					options: { recursive: true, skipTrashBin: true },
				},
			],
		});

		expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

		expect(Captured[0]).toHaveLength(4);

		expect(Captured[0]![0].oldResource).toBeUndefined();

		expect(Captured[0]![0].newResource.toString()).toBe(
			"file:///c%3A/Work/new.ts",
		);

		expect(Captured[0]![0].options).toEqual({
			ignoreIfExists: true,
			overwrite: false,
		});

		expect(Captured[0]![1]).toMatchObject({
			metadata: Metadata,

			options: { overwrite: true },
		});

		expect(Captured[0]![1].oldResource.toString()).toBe(
			"file:///c%3A/Work/a.ts",
		);

		expect(Captured[0]![1].newResource.toString()).toBe(
			"file:///c%3A/Work/b.ts",
		);

		expect(Captured[0]![1]).not.toHaveProperty("from");

		expect(Captured[0]![1]).not.toHaveProperty("to");

		expect(Captured[0]![1]).not.toHaveProperty("_type");

		expect(Captured[0]![2].oldResource.toString()).toBe(
			"file:///c%3A/Work/b.ts",
		);

		expect(Captured[0]![2].newResource.toString()).toBe(
			"file:///c%3A/Work/copy.ts",
		);

		expect(Captured[0]![2].options).toEqual({
			copy: true,
			overwrite: true,
		});

		expect(Captured[0]![3].newResource).toBeUndefined();

		expect(Captured[0]![3].oldResource.toString()).toBe(
			"file:///c%3A/Work/old.ts",
		);

		expect(Captured[0]![3].options).toEqual({
			recursive: true,
			skipTrashBin: true,
		});
	});

	it("matches open models across URI case and encoding differences and uses the model URI", async () => {
		const ModelA = CreateModel(
			"file:///c%3A/Users/Nikola/Work/file.ts",

			"/c:/Users/Nikola/Work/file.ts",
		);

		const ModelB = CreateModel(
			"file:///d%3A/Users/Nikola/Work/other%20file.ts",

			"/d:/Users/Nikola/Work/other file.ts",
		);

		const Captured: any[][] = [];

		const BulkEdit = {
			apply: vi.fn(async (Edits: any[]) => {
				Captured.push(Edits);

				return { ariaSummary: "", isApplied: true };
			}),
		};

		const { Bridge } = await BuildInstall({
			BulkEdit,

			Models: { getModel: vi.fn(), getModels: () => [ModelA, ModelB] },
		});

		await Bridge.Emit("sky://editor/applyEdits", {
			edits: [
				{
					edits: [
						{
							newText: "case",

							range: {
								end: { character: 0, line: 0 },

								start: { character: 0, line: 0 },
							},
						},
					],

					resource: {
						authority: "",

						path: "/C:/Users/Nikola/Work/file.ts",

						scheme: "file",
					},
				},

				{
					edits: [
						{
							newText: "encoded",

							range: {
								end: { character: 0, line: 0 },

								start: { character: 0, line: 0 },
							},
						},
					],

					resource: "file:///D:/Users/Nikola/Work/other file.ts",
				},
			],
		});

		expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

		expect(Captured[0]).toHaveLength(2);

		expect(Captured[0]![0].resource).toBe(ModelA.uri);

		expect(Captured[0]![0].resource.toString()).toBe(
			"file:///c%3A/Users/Nikola/Work/file.ts",
		);

		expect(Captured[0]![1].resource).toBe(ModelB.uri);

		expect(Captured[0]![1].resource.toString()).toBe(
			"file:///d%3A/Users/Nikola/Work/other%20file.ts",
		);
	});

	it("falls back to direct model edits with canonical URI matching when BulkEdit rejects", async () => {
		const Model = CreateModel(
			"file:///c%3A/Users/Nikola/Work/file.ts",

			"/c:/Users/Nikola/Work/file.ts",
		);

		const BulkEdit = {
			apply: vi.fn(async () => {
				throw new Error("Unsupported edit");
			}),
		};

		const { Bridge, ResolveUIRequest } = await BuildInstall({
			BulkEdit,

			Models: { getModel: vi.fn(), getModels: () => [Model] },
		});

		await Bridge.Emit("sky://workspace/applyEdit", {
			Payload: {
				edits: [
					{
						edits: [
							{
								newText: "patched",

								range: {
									end: { character: 0, line: 0 },

									start: { character: 0, line: 0 },
								},
							},
						],

						resource: {
							authority: "",

							path: "/C:/Users/Nikola/Work/file.ts",

							scheme: "file",
						},
					},
				],
			},

			RequestIdentifier: "apply-fallback",
		});

		expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

		expect(Model.applyEdits).toHaveBeenCalledTimes(1);

		expect(Model.applyEdits).toHaveBeenCalledWith([
			{
				forceMoveMarkers: true,

				range: {
					endColumn: 1,
					endLineNumber: 1,
					startColumn: 1,
					startLineNumber: 1,
				},

				text: "patched",
			},
		]);

		expect(ResolveUIRequest).toHaveBeenCalledWith("apply-fallback", true);
	});

	it("applies Mountain's raw { uri, edits } editor/applyEdits shape", async () => {
		const Model = CreateModel(
			"file:///c%3A/Users/Nikola/Work/file.ts",

			"/c:/Users/Nikola/Work/file.ts",
		);

		const Captured: any[][] = [];

		const BulkEdit = {
			apply: vi.fn(async (Edits: any[]) => {
				Captured.push(Edits);

				return { ariaSummary: "", isApplied: true };
			}),
		};

		const { Bridge } = await BuildInstall({
			BulkEdit,

			Models: { getModel: vi.fn(), getModels: () => [Model] },
		});

		await Bridge.Emit("sky://editor/applyEdits", {
			edits: [
				{
					newText: "raw",

					range: {
						end: { character: 0, line: 0 },

						start: { character: 0, line: 0 },
					},
				},
			],

			uri: "file:///C:/Users/Nikola/Work/file.ts",
		});

		expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

		expect(Captured[0]).toHaveLength(1);

		expect(Captured[0]![0].resource).toBe(Model.uri);

		expect(Captured[0]![0].textEdit).toEqual({
			range: {
				endColumn: 1,
				endLineNumber: 1,
				startColumn: 1,
				startLineNumber: 1,
			},

			text: "raw",
		});
	});

	it("applies flat upstream file edits through Mountain IPC and routes copy through BulkEdit", async () => {
		const Captured: any[][] = [];

		const BulkEdit = {
			apply: vi.fn(async (Edits: any[]) => {
				Captured.push(Edits);

				return { ariaSummary: "", isApplied: true };
			}),
		};

		const { Bridge, Invoke, ResolveUIRequest } = await BuildInstall({
			BulkEdit,
		});

		await Bridge.Emit("sky://workspace/applyEdit", {
			Payload: {
				edits: [
					{
						metadata: {
							label: "Rename",

							needsConfirmation: false,
						},

						newResource: "file:///c%3A/Work/b.ts",

						oldResource: "file:///c%3A/Work/a.ts",

						options: { overwrite: true },
					},

					{
						newResource: "file:///c%3A/Work/copy.ts",

						oldResource: "file:///c%3A/Work/b.ts",

						options: { copy: true },
					},
				],
			},

			RequestIdentifier: "apply-file-edits",
		});

		expect(Invoke).toHaveBeenCalledWith("MountainIPCInvoke", {
			method: "file:rename",

			params: [
				"file:///c%3A/Work/a.ts",

				"file:///c%3A/Work/b.ts",

				{ overwrite: true },
			],
		});

		expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

		expect(Captured[0]).toHaveLength(1);

		expect(Captured[0]![0].oldResource.toString()).toBe(
			"file:///c%3A/Work/b.ts",
		);

		expect(Captured[0]![0].newResource.toString()).toBe(
			"file:///c%3A/Work/copy.ts",
		);

		expect(Captured[0]![0].options).toEqual({ copy: true });

		expect(ResolveUIRequest).toHaveBeenCalledWith(
			"apply-file-edits",

			true,
		);
	});

	it("resolves false when BulkEdit reports isApplied false", async () => {
		const Model = CreateModel(
			"file:///c%3A/Work/file.ts",

			"/c:/Work/file.ts",
		);

		const BulkEdit = {
			apply: vi.fn(async () => ({
				ariaSummary: "not applied",

				isApplied: false,
			})),
		};

		const { Bridge, ResolveUIRequest } = await BuildInstall({
			BulkEdit,

			Models: { getModel: vi.fn(), getModels: () => [Model] },
		});

		await Bridge.Emit("sky://workspace/applyEdit", {
			Payload: {
				edits: [
					{
						edits: [
							{
								newText: "x",

								range: {
									end: { character: 0, line: 0 },

									start: { character: 0, line: 0 },
								},
							},
						],

						resource: "file:///c%3A/Work/file.ts",
					},
				],
			},

			RequestIdentifier: "apply-not-applied",
		});

		expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

		expect(Model.applyEdits).not.toHaveBeenCalled();

		expect(ResolveUIRequest).toHaveBeenCalledWith(
			"apply-not-applied",

			false,
		);
	});

	it("resolves false when BulkEdit rejects and no open model matches the URI", async () => {
		const BulkEdit = {
			apply: vi.fn(async () => {
				throw new Error("Unsupported edit");
			}),
		};

		const { Bridge, ResolveUIRequest } = await BuildInstall({
			BulkEdit,

			Models: { getModel: vi.fn(() => null), getModels: () => [] },
		});

		await Bridge.Emit("sky://workspace/applyEdit", {
			Payload: {
				edits: [
					{
						edits: [
							{
								newText: "x",

								range: {
									end: { character: 0, line: 0 },

									start: { character: 0, line: 0 },
								},
							},
						],

						resource: "file:///c%3A/Work/missing.ts",
					},
				],
			},

			RequestIdentifier: "apply-missing",
		});

		expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

		expect(ResolveUIRequest).toHaveBeenCalledWith("apply-missing", false);
	});

	it("showTextDocument normalizes position/options and replies with the editor id", async () => {
		const { Bridge, ResolveUIRequest, Workbench } = await BuildInstall();

		const Selection = {
			endColumn: 3,

			endLineNumber: 2,

			startColumn: 1,

			startLineNumber: 2,
		};

		await Bridge.Emit("sky://window/showTextDocument", {
			Payload: {
				pinned: true,

				position: 2,

				preserveFocus: true,

				selection: Selection,

				uri: "file:///a.ts",
			},

			RequestIdentifier: "show-1",
		});

		expect(Workbench.commands.executeCommand).toHaveBeenCalledWith(
			"_workbench.open",

			expect.objectContaining({ path: "/a.ts" }),

			[
				2,

				{
					pinned: true,

					preserveFocus: true,

					selection: Selection,
				},
			],
		);

		expect(ResolveUIRequest).toHaveBeenCalledWith("show-1", {
			editorId: "1~e1-text-file:///a.ts",

			preserveFocus: true,

			uri: "file:///a.ts",

			viewColumn: 3,
		});
	});

	it("showTextDocument maps position -2 to Beside and external schemes to openExternal", async () => {
		const { Bridge, Invoke, ResolveUIRequest, Workbench } =
			await BuildInstall();

		await Bridge.Emit("sky://window/showTextDocument", {
			Payload: {
				position: -2,

				uri: "file:///a.ts",
			},

			RequestIdentifier: "show-beside",
		});

		expect(Workbench.commands.executeCommand).toHaveBeenCalledWith(
			"_workbench.open",

			expect.anything(),

			[-2, { preserveFocus: false }],
		);

		expect(ResolveUIRequest).toHaveBeenCalledWith(
			"show-beside",

			expect.objectContaining({ viewColumn: -2 }),
		);

		Workbench.commands.executeCommand.mockClear();

		await Bridge.Emit("sky://window/showTextDocument", {
			Payload: { uri: "https://example.com" },

			RequestIdentifier: "show-external",
		});

		expect(
			Invoke.mock.calls.some(
				([Command, Args]) =>
					Command === "MountainIPCInvoke" &&
					Args?.method === "nativeHost:openExternal" &&
					Args?.params?.[0] === "https://example.com",
			),
		).toBe(true);

		expect(ResolveUIRequest).toHaveBeenCalledWith("show-external", {
			uri: "https://example.com",

			viewColumn: null,
		});

		expect(Workbench.commands.executeCommand).not.toHaveBeenCalled();
	});

	describe("native extension-host RPC keeps editor apply paths active", () => {
		const Global = globalThis as unknown as {
			__LAND_EXTHOST_NATIVE_RPC__?: unknown;
		};

		const Original = Global.__LAND_EXTHOST_NATIVE_RPC__;

		afterEach(() => {
			if (Original === undefined)

				delete Global.__LAND_EXTHOST_NATIVE_RPC__;

			else Global.__LAND_EXTHOST_NATIVE_RPC__ = Original;
		});

		it("applies WorkspaceEdit through BulkEdit.apply under native RPC and resolves only after it", async () => {
			Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

			let ReleaseApply: (() => void) | undefined;

			const BulkEdit = {
				apply: vi.fn(
					() =>
						new Promise<void>((Resolve) => {
							ReleaseApply = Resolve;
						}),
				),
			};

			const { Bridge, ResolveUIRequest } = await BuildInstall({
				BulkEdit,
			});

			const Emission = Bridge.Emit("sky://workspace/applyEdit", {
				Payload: {
					edits: [
						{
							edits: [
								{
									range: {
										endColumn: 1,

										endLineNumber: 1,

										startColumn: 1,

										startLineNumber: 1,
									},

									text: "applied",
								},
							],

							resource: "file:///native.ts",
						},
					],
				},

				RequestIdentifier: "apply-native",
			});

			await Flush();

			expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

			expect(ResolveUIRequest).not.toHaveBeenCalled();

			ReleaseApply?.();

			await Emission;

			expect(ResolveUIRequest).toHaveBeenCalledWith("apply-native", true);
		});

		it("resolves false under native RPC when BulkEdit.apply rejects and no model matches", async () => {
			Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

			const BulkEdit = {
				apply: vi.fn(async () => {
					throw new Error("apply rejected");
				}),
			};

			const { Bridge, ResolveUIRequest } = await BuildInstall({
				BulkEdit,
			});

			await Bridge.Emit("sky://workspace/applyEdit", {
				Payload: {
					edits: [
						{
							edits: [
								{
									range: {
										endColumn: 1,

										endLineNumber: 1,

										startColumn: 1,

										startLineNumber: 1,
									},

									text: "lost",
								},
							],

							resource: "file:///missing.ts",
						},
					],
				},

				RequestIdentifier: "apply-native-fail",
			});

			expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

			expect(ResolveUIRequest).toHaveBeenCalledWith(
				"apply-native-fail",

				false,
			);
		});

		it("applies fire-and-forget editor/applyEdits under native RPC", async () => {
			Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

			const BulkEdit = { apply: vi.fn(async () => undefined) };

			const { Bridge } = await BuildInstall({ BulkEdit });

			await Bridge.Emit("sky://editor/applyEdits", {
				edits: [
					{
						edits: [
							{
								range: {
									endColumn: 1,

									endLineNumber: 1,

									startColumn: 1,

									startLineNumber: 1,
								},

								text: "fire-and-forget",
							},
						],

						resource: "file:///native.ts",
					},
				],
			});

			expect(BulkEdit.apply).toHaveBeenCalledTimes(1);
		});

		it("applies editor/apply-text-edits under native RPC while keeping the stock-renderer forwarders skipped", async () => {
			Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

			InstallFakeDOM();

			const ExecuteEdits = vi.fn();

			const onDidChangeModelContent = vi.fn();

			const FakeEditor: any = {
				executeEdits: ExecuteEdits,

				getModel: () => ({
					uri: { toString: () => "file:///native.ts" },
				}),

				onDidChangeModelContent,
			};

			const onCodeEditorAdd = vi.fn();

			const onCodeEditorRemove = vi.fn();

			const onDidSave = vi.fn();

			const Services: Record<string, any> = {
				CodeEditorService: {
					listCodeEditors: () => [FakeEditor],

					onCodeEditorAdd,

					onCodeEditorRemove,
				},

				TextFile: { files: { onDidSave } },
			};

			InstallFakeServices(Services);

			const Bridge = CreateFakeBridge();

			await InstallEditorOperations({
				GetServices: () => Services,

				Invoke: vi.fn(async () => undefined),

				Register: Bridge.Register,
			});

			await Bridge.Emit("sky://editor/apply-text-edits", {
				edits: [
					{
						range: {
							endColumn: 1,

							endLineNumber: 1,

							startColumn: 1,

							startLineNumber: 1,
						},

						text: "hello",
					},
				],

				uri: "file:///native.ts",
			});

			expect(ExecuteEdits).toHaveBeenCalledTimes(1);

			expect(ExecuteEdits.mock.calls[0]![0]).toBe("extension-host");

			expect(ExecuteEdits.mock.calls[0]![1]).toEqual([
				expect.objectContaining({ text: "hello" }),
			]);

			// Stock renderer owns document sync and save in native mode: the legacy
			// `sky:model:contentChanged` and `textFile:save` forwarders stay skipped.
			expect(onCodeEditorAdd).not.toHaveBeenCalled();

			expect(onCodeEditorRemove).not.toHaveBeenCalled();

			expect(onDidSave).not.toHaveBeenCalled();

			expect(onDidChangeModelContent).not.toHaveBeenCalled();
		});

		it("falls back to flat BulkEdit.apply for editor/apply-text-edits when executeEdits is refused", async () => {
			InstallFakeDOM();

			const ModelURI: any = {
				authority: "",
				fragment: "",
				fsPath: "c:\\Work\\file.ts",
				path: "/c:/Work/file.ts",
				query: "",
				scheme: "file",
				toString: () => "file:///c%3A/Work/file.ts",
				with: (Change: any) => ({ ...ModelURI, ...Change }),
			};

			const ExecuteEdits = vi.fn(() => false);

			const FakeEditor: any = {
				executeEdits: ExecuteEdits,
				getModel: () => ({ uri: ModelURI }),
			};

			const Captured: any[][] = [];

			const BulkEdit = {
				apply: vi.fn(async (Edits: any[]) => {
					Captured.push(Edits);

					return { ariaSummary: "", isApplied: true };
				}),
			};

			const Services: Record<string, any> = {
				BulkEdit,
				CodeEditorService: {
					listCodeEditors: () => [FakeEditor],
					onCodeEditorAdd: vi.fn(),
					onCodeEditorRemove: vi.fn(),
				},
				Models: {
					getModel: vi.fn(),
					getModels: () => [{ applyEdits: vi.fn(), uri: ModelURI }],
				},
				TextFile: { files: { onDidSave: vi.fn() } },
				URI: CreateFakeURI(),
			};

			InstallFakeServices(Services);

			const Bridge = CreateFakeBridge();

			await InstallEditorOperations({
				GetServices: () => Services,
				Invoke: vi.fn(async () => undefined),
				Register: Bridge.Register,
			});

			await Bridge.Emit("sky://editor/apply-text-edits", {
				edits: [
					{
						range: {
							_end: { _character: 0, _line: 0 },
							_start: { _character: 0, _line: 0 },
						},
						text: "runtime-probe-editorEdit",
					},
				],
				uri: "file:///C:/Work/file.ts",
			});

			expect(ExecuteEdits).toHaveBeenCalledTimes(1);

			expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

			expect(Captured[0]).toHaveLength(1);

			expect(Captured[0]![0].resource).toBe(ModelURI);

			expect(Captured[0]![0].textEdit).toEqual({
				range: {
					endColumn: 1,
					endLineNumber: 1,
					startColumn: 1,
					startLineNumber: 1,
				},
				text: "runtime-probe-editorEdit",
			});
		});

		it("applies editor/apply-text-edits through BulkEdit when no editor is listed", async () => {
			InstallFakeDOM();

			const ModelURI: any = {
				authority: "",
				fragment: "",
				fsPath: "c:\\Work\\file.ts",
				path: "/c:/Work/file.ts",
				query: "",
				scheme: "file",
				toString: () => "file:///c%3A/Work/file.ts",
				with: (Change: any) => ({ ...ModelURI, ...Change }),
			};

			const Captured: any[][] = [];

			const BulkEdit = {
				apply: vi.fn(async (Edits: any[]) => {
					Captured.push(Edits);

					return { ariaSummary: "", isApplied: true };
				}),
			};

			const Services: Record<string, any> = {
				BulkEdit,
				CodeEditorService: {
					listCodeEditors: () => [],
					onCodeEditorAdd: vi.fn(),
					onCodeEditorRemove: vi.fn(),
				},
				Models: {
					getModel: vi.fn(),
					getModels: () => [{ applyEdits: vi.fn(), uri: ModelURI }],
				},
				TextFile: { files: { onDidSave: vi.fn() } },
				URI: CreateFakeURI(),
			};

			InstallFakeServices(Services);

			const Bridge = CreateFakeBridge();

			await InstallEditorOperations({
				GetServices: () => Services,
				Invoke: vi.fn(async () => undefined),
				Register: Bridge.Register,
			});

			await Bridge.Emit("sky://editor/apply-text-edits", {
				edits: [
					{
						range: {
							_end: { _character: 0, _line: 0 },
							_start: { _character: 0, _line: 0 },
						},
						text: "runtime-probe-editorEdit",
					},
				],
				uri: "file:///C:/Work/file.ts",
			});

			expect(BulkEdit.apply).toHaveBeenCalledTimes(1);

			expect(Captured[0]![0].resource).toBe(ModelURI);
		});
	});
});

describe("editor bridge cross-package contracts", () => {
	it("Mountain emits the tab-close payloads the installer reads", () => {
		for (const Token of [
			'"sky://editor/tab-close"',

			'"sky://editor/tab-group-close"',

			'"tabIDs": Requested',

			'"tabs": CloseEntries',

			'"groupIDs": Requested',

			'"groups": CloseGroups',

			'"preserveFocus": PreserveFocus',
		]) {
			expect(MainThreadEditors, Token).toContain(Token);
		}
	});

	it("Mountain preserves and Cocoon normalizes the tab input descriptor", () => {
		for (const Token of [
			"Input:Option<Value>",

			'DTO["input"] = Input.clone()',

			'NormalizedTab["input"] = Input.clone()',

			'Entry["input"] = Input.clone()',

			"tab_snapshot_dto_preserves_input_descriptor",
		]) {
			expect(DispatchMatch, Token).toContain(Token);
		}

		for (const Token of [
			"const TabInputKind = {",

			"NormalizeTabInput",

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

	it("Mountain mirrors the showTextDocument normalization and RPC shape", () => {
		for (const Marker of [
			"pub fn Fn(Position:i64) -> Option<i64> {",

			"Some(Position + 1)",

			"Some(-2)",

			"pub fn Fn(Parameters:&Value) -> Value {",

			'"preserveFocus": Options',

			'"uri": URI,',

			'"viewColumn": ViewColumn,',

			'Payload["selection"] = Selection;',

			'Payload["pinned"] = serde_json::Value::Bool(Pinned);',

			'"sky://window/showTextDocument"',

			"SendUserInterfaceRequest::Fn(",
		]) {
			expect(WindowUI, Marker).toContain(Marker);
		}

		for (const Marker of [
			'"preserveFocus": Request.preserve_focus,',

			"let ViewColumn = ViewColumnOf::Fn(Request.view_column);",

			"2..=10 => Some(i64::from(Column - 1)),",

			'"sky://window/showTextDocument"',
		]) {
			expect(ShowTextDocumentRPC, Marker).toContain(Marker);
		}
	});
});

describe("editor operations late cel:services-ready wiring", () => {
	it("re-attaches save, active-editor, diff, visible-editor, tab and inset-close listeners once services appear", async () => {
		const { Window } = InstallFakeDOM();

		// Install with an empty service bag: every workbench listener section
		// must skip without throwing and wait for `cel:services-ready`.
		const Services: Record<string, any> = {};

		InstallFakeServices(Services);

		const Bridge = CreateFakeBridge();

		const Invoke = vi.fn(async () => undefined);

		await InstallEditorOperations({
			GetServices: () => Services,

			Invoke,

			Register: Bridge.Register,
		});

		let ActiveEditorCallback: ((Editor: any) => void) | undefined;

		const onDidChangeActiveCodeEditor = vi.fn((Callback: any) => {
			ActiveEditorCallback = Callback;

			return { dispose: vi.fn() };
		});

		let SaveCallback: ((Event: any) => void) | undefined;

		const onDidSave = vi.fn((Callback: any) => {
			SaveCallback = Callback;
		});

		const onDidActiveEditorChange = vi.fn(() => ({ dispose: vi.fn() }));

		const onDidVisibleEditorsChange = vi.fn(() => ({ dispose: vi.fn() }));

		const onDidCloseEditor = vi.fn(() => ({ dispose: vi.fn() }));

		const Group: any = {
			closeEditors: vi.fn(async () => true),

			count: 0,

			editors: [],

			id: 1,

			index: 0,

			onDidModelChange: vi.fn(),

			onDidMoveEditor: vi.fn(),
		};

		const onDidChangeActiveGroup = vi.fn();

		const onDidAddGroup = vi.fn();

		const onDidRemoveGroup = vi.fn();

		const EditorGroups: any = {
			activeGroup: Group,

			getGroup: vi.fn(() => Group),

			groups: [Group],

			onDidAddGroup,

			onDidChangeActiveGroup,

			onDidCloseEditor,

			onDidRemoveGroup,
		};

		const Editor: any = {
			activeEditor: null,

			activeEditorPane: undefined,

			onDidActiveEditorChange,

			onDidCloseEditor,

			onDidVisibleEditorsChange,

			visibleTextEditorControls: [],
		};

		const CodeEditorService: any = {
			listCodeEditors: vi.fn(() => []),

			onCodeEditorAdd: vi.fn(),

			onCodeEditorRemove: vi.fn(),

			onDidChangeActiveCodeEditor,
		};

		Object.assign(Services, {
			CodeEditorService,

			Editor,

			EditorGroups,

			TextFile: { files: { onDidSave } },
		});

		Window.Dispatch("cel:services-ready");

		expect(onDidChangeActiveCodeEditor).toHaveBeenCalledTimes(1);

		expect(onDidSave).toHaveBeenCalledTimes(1);

		expect(onDidActiveEditorChange).toHaveBeenCalledTimes(1);

		expect(onDidVisibleEditorsChange).toHaveBeenCalledTimes(1);

		expect(onDidChangeActiveGroup).toHaveBeenCalledTimes(1);

		expect(onDidRemoveGroup).toHaveBeenCalledTimes(1);

		expect(onDidAddGroup).toHaveBeenCalledTimes(2);

		expect(onDidCloseEditor).toHaveBeenCalledTimes(2);

		// A second `cel:services-ready` must not double-subscribe any section.
		Window.Dispatch("cel:services-ready");

		expect(onDidChangeActiveCodeEditor).toHaveBeenCalledTimes(1);

		expect(onDidSave).toHaveBeenCalledTimes(1);

		expect(onDidActiveEditorChange).toHaveBeenCalledTimes(1);

		expect(onDidVisibleEditorsChange).toHaveBeenCalledTimes(1);

		expect(onDidChangeActiveGroup).toHaveBeenCalledTimes(1);

		expect(onDidRemoveGroup).toHaveBeenCalledTimes(1);

		expect(onDidAddGroup).toHaveBeenCalledTimes(2);

		expect(onDidCloseEditor).toHaveBeenCalledTimes(2);

		// The late-attached listeners are live: an active-editor change emits
		// `sky:editor:activeChanged` and a workbench save emits `textFile:save`.
		const FakeEditor: any = {
			getModel: () => ({ uri: { toString: () => "file:///late.ts" } }),

			getSelections: () => [],

			onDidChangeConfiguration: vi.fn(() => ({ dispose: vi.fn() })),

			onDidChangeCursorSelection: vi.fn(() => ({ dispose: vi.fn() })),

			onDidScrollChange: vi.fn(() => ({ dispose: vi.fn() })),
		};

		ActiveEditorCallback?.(FakeEditor);

		SaveCallback?.({
			model: {
				resource: {
					fsPath: "C:/late.ts",

					path: "/late.ts",

					toString: () => "file:///late.ts",
				},
			},
		});

		await Flush();

		const Methods = Invoke.mock.calls
			.filter((Call) => Call[0] === "MountainIPCInvoke")
			.map((Call) => (Call[1] as any)?.method);

		expect(Methods).toContain("sky:editor:activeChanged");

		expect(Methods).toContain("textFile:save");
	});
});
