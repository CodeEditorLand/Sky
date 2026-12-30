/**
 * # Sky/Test/NotebooksBridge.test.ts: behavior tests for the notebook bridge installer.
 *
 * @module Test/NotebooksBridge
 *
 * ## Contract
 *
 * - `InstallNotebooks` registers the nine notebook channels (lifecycle,
 *   editor-properties/document-changed and the four kernel channels).
 * - `sky://notebook/document-changed` relays `cel:notebook:document-changed`
 *   and forwards `cocoon:notify`
 *   `ExtHostNotebookDocuments$acceptModelChanged` with
 *   `[uri, { value: { rawEvents, versionId } }, dirty, metadata]`.
 * - `sky://notebook/editor-properties-changed` relays its DOM mirror and
 *   forwards `ExtHostNotebookEditors$acceptEditorPropertiesChanged` plus
 *   `$acceptEditorViewColumns` when a numeric viewColumn is present.
 * - `sky://notebook/kernel-registered` registers a kernel with
 *   `INotebookKernelService.registerKernel`; the kernel's
 *   `executeNotebookCellsRequest`/`cancelNotebookCellExecution` forward
 *   `cocoon:request` `ExtHostNotebookKernels$executeCells`/`$cancelCells`;
 *   `kernel-affinity` calls `updateKernelNotebookAffinity`; `kernel-removed`
 *   disposes the registration; workbench selection is forwarded as
 *   `$acceptNotebookAssociation`.
 * - DOM `cel:notebook:close`/`save`/`kernel-source-actions`/`post-renderer-message`
 *   forward to Mountain's `sky:notebook:closed`, `trySaveNotebook`,
 *   `sky:notebook:provideKernelSourceActions` and
 *   `sky:notebook:postRendererMessage`.
 * - Mountain's `MainThreadNotebooks` emits both notebook document channels
 *   and the four kernel channels; Cocoon's `Reverse` normalizes notebook
 *   change events (cross-package source contract checks; Mountain and Cocoon
 *   are not executed from Sky's test runner).
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - The fake workbench kernel service captures the kernel object; the real
 *   notebook editor and model are not executed.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it, vi } from "vitest";

import InstallNotebooks from "../Source/Function/Sky/Bridge/InstallNotebooks.js";

import {
	CreateFakeBridge,
	CreateFakeURI,
	Flush,
	InstallFakeDOM,
	InstallFakeServices,
	InstallFakeTauri,
} from "./FakeBridge.js";

vi.mock("@codeeditorland/wind/Target/IPC/SkyEvent.js", () => ({
	default: {
		NotebookCellStatusBar: "sky://notebook/cell-status-bar",

		NotebookClosed: "sky://notebook/closed",

		NotebookOpened: "sky://notebook/opened",
	},
}));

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

const MainThreadNotebooks = ReadTree(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/MainThread/MainThreadNotebooks",
);

const ReverseNotebook = [
	Read(
		"Element/Cocoon/Source/Protocol/Reverse/Notebook/Function/NormalizeNotebookChangeEvents.ts",
	),

	Read(
		"Element/Cocoon/Source/Protocol/Reverse/Notebook/Function/NormalizeNotebookModelChangeEvents.ts",
	),

	Read(
		"Element/Cocoon/Source/Protocol/Reverse/Notebook/Route/NotebookDocumentChangeRoute.ts",
	),

	Read(
		"Element/Cocoon/Source/Protocol/Reverse/Notebook/Route/NotebookModelChangeRoute.ts",
	),

	Read(
		"Element/Cocoon/Source/Protocol/Reverse/Route/Value/ReverseNotifications.ts",
	),
].join("\n");

const NotebookChannels = [
	"sky://notebook/opened",

	"sky://notebook/closed",

	"sky://notebook/cell-status-bar",

	"sky://notebook/editor-properties-changed",

	"sky://notebook/document-changed",

	"sky://notebook/kernel-registered",

	"sky://notebook/kernel-updated",

	"sky://notebook/kernel-removed",

	"sky://notebook/kernel-affinity",
];

const MethodCalls = (Calls: any[], Method: string): any[] =>
	Calls.filter(
		(Call) =>
			Call.Command === "MountainIPCInvoke" &&
			Call.Args?.method === Method,
	).map((Call) => Call.Args);

const CocoonNotify = (Calls: any[], Method: string): any[] =>
	MethodCalls(Calls, "cocoon:notify").filter(
		(Call) => Call.params?.[0] === Method,
	);

describe("notebook bridge installer behavior", () => {
	it("registers the notebook channels and forwards document/editor changes to Cocoon", async () => {
		const { Dispatched } = InstallFakeDOM();

		const { Calls } = InstallFakeTauri();

		InstallFakeServices({ URI: CreateFakeURI() });

		const Bridge = CreateFakeBridge();

		await InstallNotebooks({ Register: Bridge.Register });

		for (const Channel of NotebookChannels) {
			expect(Bridge.Channels.has(Channel), Channel).toBe(true);
		}

		const RawEvents = [{ changes: [], kind: 1 }];

		await Bridge.Emit("sky://notebook/document-changed", {
			dirty: true,

			metadata: { custom: 1 },

			rawEvents: RawEvents,

			uri: "file:///a.ipynb",

			versionId: 2,
		});

		await Flush();

		const ModelChanged = CocoonNotify(
			Calls,

			"ExtHostNotebookDocuments$acceptModelChanged",
		);

		expect(ModelChanged).toHaveLength(1);

		expect(ModelChanged[0].params[1]).toEqual([
			"file:///a.ipynb",

			{ value: { rawEvents: RawEvents, versionId: 2 } },

			true,

			{ custom: 1 },
		]);

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:notebook:document-changed",
			),
		).toBe(true);

		await Bridge.Emit("sky://notebook/editor-properties-changed", {
			editorId: "ed1",

			selections: [
				{ end: 4, start: 1 },
				{ end: 8, start: 5 },
			],

			viewColumn: 2,
		});

		await Flush();

		const Properties = CocoonNotify(
			Calls,

			"ExtHostNotebookEditors$acceptEditorPropertiesChanged",
		);

		expect(Properties).toHaveLength(1);

		expect(Properties[0].params[1]).toEqual([
			"ed1",

			{
				selections: {
					selections: [
						{ end: 4, start: 1 },
						{ end: 8, start: 5 },
					],
				},
			},
		]);

		const ViewColumns = CocoonNotify(
			Calls,

			"ExtHostNotebookEditors$acceptEditorViewColumns",
		);

		expect(ViewColumns).toHaveLength(1);

		expect(ViewColumns[0].params[1]).toEqual([{ ed1: 2 }]);

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:notebook:editor-properties-changed",
			),
		).toBe(true);

		await Bridge.Emit("sky://notebook/opened", {
			uri: "file:///b.ipynb",

			viewType: "jupyter",
		});

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:notebook:opened",
			),
		).toBe(true);

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "window" &&
					Event.Type === "cel:notebook:bound",
			),
		).toBe(true);
	});

	it("registers kernels, forwards execute/cancel/selection and applies affinity", async () => {
		InstallFakeDOM();

		const { Calls } = InstallFakeTauri((Command, Args) => {
			if (
				Command === "MountainIPCInvoke" &&
				Args?.method === "cocoon:request"
			) {
				return true;
			}

			return undefined;
		});

		let OnSelection: ((Event: any) => void) | undefined;

		const Registration = { dispose: vi.fn() };

		const KernelService = {
			onDidChangeSelectedNotebooks: vi.fn(
				(Handler: (Event: any) => void) => {
					OnSelection = Handler;

					return { dispose: vi.fn() };
				},
			),

			registerKernel: vi.fn(() => Registration),

			selectKernelForNotebook: vi.fn(),

			updateKernelNotebookAffinity: vi.fn(),
		};

		InstallFakeServices({
			NotebookKernel: KernelService,

			URI: CreateFakeURI(),
		});

		const Bridge = CreateFakeBridge();

		await InstallNotebooks({ Register: Bridge.Register });

		await Bridge.Emit("sky://notebook/kernel-registered", {
			extensionId: "ext.one",

			handle: "k1",

			id: "kernel-1",

			label: "Kernel One",

			notebookType: "jupyter",

			supportedLanguages: ["python"],
		});

		expect(KernelService.registerKernel).toHaveBeenCalledTimes(1);

		const Kernel = KernelService.registerKernel.mock.calls[0]![0];

		expect(Kernel).toMatchObject({
			id: "kernel-1",

			label: "Kernel One",

			viewType: "jupyter",
		});

		await Kernel.executeNotebookCellsRequest("file:///a.ipynb", [1, 2]);

		expect(
			MethodCalls(Calls, "cocoon:request").some(
				(Call) =>
					Call.params[0] === "ExtHostNotebookKernels$executeCells" &&
					Call.params[1][0] === "k1" &&
					Call.params[1][1] === "file:///a.ipynb" &&
					Call.params[1][2].length === 2,
			),
		).toBe(true);

		await Kernel.cancelNotebookCellExecution("file:///a.ipynb", [3]);

		expect(
			MethodCalls(Calls, "cocoon:request").some(
				(Call) =>
					Call.params[0] === "ExtHostNotebookKernels$cancelCells" &&
					Call.params[1][0] === "k1" &&
					Call.params[1][2][0] === 3,
			),
		).toBe(true);

		await Bridge.Emit("sky://notebook/kernel-affinity", {
			handle: "k1",

			priority: 2,

			uri: "file:///a.ipynb",
		});

		expect(KernelService.updateKernelNotebookAffinity).toHaveBeenCalledWith(
			Kernel,

			expect.objectContaining({ path: "/a.ipynb" }),

			2,
		);

		OnSelection?.({
			newKernel: undefined,

			notebook: { toString: () => "file:///a.ipynb" },

			oldKernel: "kernel-1",
		});

		await Flush();

		const Associations = CocoonNotify(
			Calls,

			"ExtHostNotebookKernels$acceptNotebookAssociation",
		);

		expect(Associations.length).toBeGreaterThanOrEqual(1);

		expect(Associations[0].params[1]).toEqual([
			"k1",

			"file:///a.ipynb",

			false,
		]);

		await Bridge.Emit("sky://notebook/kernel-removed", { handle: "k1" });

		expect(Registration.dispose).toHaveBeenCalledTimes(1);
	});

	it("forwards DOM notebook close/save/pull/message events to Mountain", async () => {
		const { Dispatched, Document } = InstallFakeDOM();

		const { Calls } = InstallFakeTauri((Command, Args) => {
			if (
				Command === "MountainIPCInvoke" &&
				Args?.method === "sky:notebook:provideKernelSourceActions"
			) {
				return ["action"];
			}

			return undefined;
		});

		InstallFakeServices({ URI: CreateFakeURI() });

		await InstallNotebooks({ Register: CreateFakeBridge().Register });

		Document.Dispatch("cel:notebook:close", { uri: "file:///a.ipynb" });

		await Flush();

		expect(
			MethodCalls(Calls, "sky:notebook:closed").some(
				(Call) => Call.params[0].uri === "file:///a.ipynb",
			),
		).toBe(true);

		Document.Dispatch("cel:notebook:save", { uri: "file:///a.ipynb" });

		await Flush();

		expect(
			Calls.some(
				(Call) =>
					Call.Command === "DispatchFrontendCommand" &&
					Call.Args.Command === "trySaveNotebook" &&
					Call.Args.Argument[0] === "file:///a.ipynb",
			),
		).toBe(true);

		Document.Dispatch("cel:notebook:kernel-source-actions", {
			handle: "k1",
		});

		await Flush();

		expect(
			MethodCalls(Calls, "sky:notebook:provideKernelSourceActions").some(
				(Call) => Call.params[0] === "k1",
			),
		).toBe(true);

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "window" &&
					Event.Type === "cel:notebook:kernel-source-actions-result",
			),
		).toBe(true);

		Document.Dispatch("cel:notebook:post-renderer-message", {
			editorId: "ed1",

			message: { text: "hi" },

			rendererId: "r1",
		});

		await Flush();

		expect(
			MethodCalls(Calls, "sky:notebook:postRendererMessage").some(
				(Call) =>
					Call.params[0] === "ed1" &&
					Call.params[1] === "r1" &&
					Call.params[2].text === "hi",
			),
		).toBe(true);
	});
});

describe("notebook bridge cross-package contracts", () => {
	it("Mountain emits the notebook document and kernel channels", () => {
		for (const Token of [
			"Transport::EmitNotebookEditorProperties: notebook editor properties emit",

			'"sky://notebook/editor-properties-changed"',

			"Transport::EmitNotebookDocumentChanged: notebook document change emit",

			'"sky://notebook/document-changed"',

			'"rawEvents": RawEvents',

			'"versionId"',
		]) {
			expect(MainThreadNotebooks, Token).toContain(Token);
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

	it("Cocoon normalizes notebook model changes and revives kind-1 output bytes", () => {
		for (const Marker of [
			"NormalizeNotebookChangeEvents",

			"NotebookDocumentChangeRoute",

			'Proxy: "$acceptModelChanged"',

			"NormalizeNotebookItem(Item)",

			"WrapSerializable({",

			"versionId:",

			"NewMetadata",
		]) {
			expect(ReverseNotebook, Marker).toContain(Marker);
		}

		for (const Marker of [
			"// ===== Notebook ModelChange cell-output buffer revival (append-only) =====",

			"NormalizeNotebookModelChangeEvents",

			"Event.kind !== 1",

			"await NormalizeNotebookItem(Item)",

			"NotebookModelChangeRoute",

			'ProxyOf(State, "ExtHostNotebookDocuments").$acceptModelChanged(',
		]) {
			expect(ReverseNotebook, Marker).toContain(Marker);
		}
	});
});
