/**
 * # Sky/Test/NotebooksBridge.test.ts: behavior tests for the notebook bridge installer.
 *
 * @module Test/NotebooksBridge
 *
 * ## Contract
 *
 * - `InstallNotebooks` registers only the three live Mountain-origin lifecycle
 *   channels (`sky://notebook/opened`, `sky://notebook/closed`,
 *   `sky://notebook/cell-status-bar`); the dead document-changed,
 *   editor-properties-changed and kernel channels are never registered.
 * - Under native extension-host RPC (`__LAND_EXTHOST_NATIVE_RPC__ === true`)
 *   stock `MainThreadNotebook*` owns every ext-host notebook flow: no Cocoon
 *   notification, no Mountain fallback command and no workbench model forward
 *   runs, while the DOM mirror and `cel:notebook:bound` still dispatch.
 * - In the non-native fallback, workbench model edits forward
 *   `ExtHostNotebookDocuments$acceptModelChanged` with the workbench
 *   `versionId` passed through unchanged and raw events converted exactly like
 *   stock `MainThreadNotebookDocuments`: kinds 1, 2, 5, 7, 8 (outputs), 9
 *   (outputItems), 10 and 12 forward; kind 11 becomes the trailing metadata
 *   argument; kinds 6, 13 and 100 are skipped. Output bytes are base64
 *   `valueBytes`.
 * - Edits made before the listener attached (model bound at `versionId > 0`)
 *   resynchronize the full cell list on every content event until the ext host
 *   knows the document, then incremental forwarding resumes.
 * - Editor selection/visible-range listeners forward
 *   `ExtHostNotebookEditors$acceptEditorPropertiesChanged` and
 *   `$acceptEditorViewColumns` only in the fallback; DOM
 *   `cel:notebook:close`/`kernel-source-actions`/`variables`/
 *   `post-renderer-message` forward to Mountain's `sky:notebook:*` commands
 *   only in the fallback, and `cel:notebook:save` never dispatches
 *   `trySaveNotebook` (stock owns save; the Mountain gate refuses it).
 * - Mountain's `MainThreadNotebooks` helpers no longer emit the removed
 *   channels; `NotebookProvider::OpenNotebookDocument` announces
 *   `addedDocuments` through `ExtHostNotebook$acceptDocumentAndEditorsDelta`;
 *   Cocoon's `Reverse` still revives kind 8/9 output buffers.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - The fakes cover the bridge surfaces only; the real workbench notebook
 *   editor/model and the Mountain runtime are not executed.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it, vi } from "vitest";

import InstallNotebooks, {
	ResetNotebooksSession,
} from "../Source/Function/Sky/Bridge/InstallNotebooks.js";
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
		const Walk = (Directory: string): void => {
			for (const Entry of fs.readdirSync(Directory, {
				withFileTypes: true,
			})) {
				const At = path.join(Directory, Entry.name);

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

const NotebookProvider = Read(
	"Element/Mountain/Configuration/Source/Environment/Core/NotebookProvider.rs",
);

/** Reads the decomposed `InstallNotebooks/` leaves in sorted order. */
const ReadTypeScriptTree = (Relative: string): string => {
	const Files: string[] = [];

	const Tree = path.join(LandRoot, Relative);

	if (fs.existsSync(Tree) && fs.statSync(Tree).isDirectory()) {
		const Walk = (Directory: string): void => {
			for (const Entry of fs.readdirSync(Directory, {
				withFileTypes: true,
			})) {
				const At = path.join(Directory, Entry.name);

				if (Entry.isDirectory()) {
					Walk(At);
				} else if (Entry.isFile() && Entry.name.endsWith(".ts")) {
					Files.push(At);
				}
			}
		};

		Walk(Tree);
	}

	Files.sort();

	return Files.map((At) => fs.readFileSync(At, "utf8")).join("\n");
};

const InstallNotebooksSource = ReadTypeScriptTree(
	"Element/Sky/Source/Function/Sky/Bridge/InstallNotebooks",
);

const CommonSkyEvent = Read(
	"Element/Common/Configuration/Source/Workbench/IPC/SkyEvent.rs",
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
].join("\n");

const LifecycleChannels = [
	"sky://notebook/opened",

	"sky://notebook/closed",

	"sky://notebook/cell-status-bar",
];

const Global = globalThis as unknown as {
	__LAND_EXTHOST_NATIVE_RPC__?: unknown;
};

const OriginalNativeRPC = Global.__LAND_EXTHOST_NATIVE_RPC__;

const SetNativeRPC = (Enabled: boolean): void => {
	if (Enabled) Global.__LAND_EXTHOST_NATIVE_RPC__ = true;
	else delete Global.__LAND_EXTHOST_NATIVE_RPC__;
};

afterEach(() => {
	ResetNotebooksSession();

	if (OriginalNativeRPC === undefined) {
		delete Global.__LAND_EXTHOST_NATIVE_RPC__;
	} else {
		Global.__LAND_EXTHOST_NATIVE_RPC__ = OriginalNativeRPC;
	}

	InstallFakeServices(null);
});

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

/** Builds one workbench notebook model fake with content listeners. */
const CreateModel = (
	VersionID: number,

	URI = "file:///a.ipynb",
): {
	Emit: (Event: any) => void;

	Model: any;
} => {
	const Listeners: Array<(Event: any) => void> = [];

	const [Scheme, ...Rest] = URI.split(":");

	const PathText = Rest.join(":");

	const Cell = {
		cellKind: 2,

		handle: 3,

		internalMetadata: { executionOrder: 1 },

		language: "python",

		metadata: { tags: ["t"] },

		outputs: [],

		textBuffer: {
			getEOL: () => "\n",

			getLinesContent: () => ["print(1)"],
		},

		uri: URI,
	};

	const Model: any = {
		cells: [Cell],

		metadata: { custom: 1 },

		onDidChangeContent: (Handler: (Event: any) => void) => {
			Listeners.push(Handler);

			return { dispose: vi.fn() };
		},

		uri: {
			authority: "",

			fragment: "",

			path: PathText,

			query: "",

			scheme: Scheme,

			toString: () => URI,
		},

		versionId: VersionID,
	};

	return {
		Emit: (Event: any) => {
			for (const Listener of [...Listeners]) Listener(Event);
		},

		Model,
	};
};

const URIComponents = (URI = "file:///a.ipynb"): any => {
	const [Scheme, ...Rest] = URI.split(":");

	return {
		authority: "",

		fragment: "",

		path: Rest.join(":"),

		query: "",

		scheme: Scheme,
	};
};

describe("notebook bridge installer behavior", () => {
	it("registers only the live lifecycle channels and mirrors them as DOM events", async () => {
		SetNativeRPC(false);

		const { Dispatched } = InstallFakeDOM();

		InstallFakeTauri();

		InstallFakeServices({ URI: CreateFakeURI() });

		const Bridge = CreateFakeBridge();

		await InstallNotebooks({ Register: Bridge.Register });

		expect(Array.from(Bridge.Channels.keys())).toEqual(LifecycleChannels);

		expect(Bridge.Order).toEqual(LifecycleChannels);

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

		await Bridge.Emit("sky://notebook/cell-status-bar", {
			index: 0,

			items: [],
		});

		await Bridge.Emit("sky://notebook/closed", {
			uri: "file:///b.ipynb",
		});

		for (const Type of [
			"cel:notebook:cell-status-bar",

			"cel:notebook:closed",
		]) {
			expect(
				Dispatched.some(
					(Event) =>
						Event.Target === "document" && Event.Type === Type,
				),

				Type,
			).toBe(true);
		}
	});

	it("forwards workbench model edits like stock MainThreadNotebookDocuments in the fallback", async () => {
		SetNativeRPC(false);

		const { Dispatched } = InstallFakeDOM();

		const { Calls } = InstallFakeTauri();

		const { Emit, Model } = CreateModel(0);

		InstallFakeServices({
			Notebook: {
				getNotebookTextModels: () => [Model],
			},

			URI: CreateFakeURI(),
		});

		const Bridge = CreateFakeBridge();

		await InstallNotebooks({ Register: Bridge.Register });

		const OutputItem = {
			data: { buffer: new TextEncoder().encode("hi") },

			mime: "text/plain",
		};

		Emit({
			rawEvents: [
				{
					changes: [[0, 1, [Model.cells[0]]]],

					kind: 1,
				},

				{ index: 0, kind: 2, length: 1, newIdx: 2 },

				{ index: 0, kind: 5, language: "python" },

				{ index: 0, kind: 7, metadata: { m: 1 } },

				{ index: 0, kind: 10 },

				{ index: 0, internalMetadata: { x: 1 }, kind: 12 },

				{
					index: 0,

					kind: 8,

					outputs: [
						{
							metadata: {},

							outputId: "o1",

							outputs: [OutputItem],
						},
					],
				},

				{
					append: false,

					index: 0,

					kind: 9,

					outputId: "o1",

					outputItems: [OutputItem],
				},

				{ kind: 11, metadata: { custom: 2 } },

				{ index: 0, kind: 13, mime: "text/x" },

				{ kind: 6 },
			],

			versionId: 7,
		});

		await Flush();

		const Changed = CocoonNotify(
			Calls,

			"ExtHostNotebookDocuments$acceptModelChanged",
		);

		expect(Changed).toHaveLength(1);

		const [URIArg, EventArg, DirtyArg, MetadataArg] = Changed[0].params[1];

		expect(URIArg).toEqual(URIComponents());

		expect(DirtyArg).toBe(true);

		expect(MetadataArg).toEqual({ custom: 2 });

		expect(EventArg.value.versionId).toBe(7);

		const Kinds = EventArg.value.rawEvents.map((Event: any) => Event.kind);

		expect(Kinds).toEqual([1, 2, 5, 7, 10, 12, 8, 9]);

		expect(EventArg.value.rawEvents[0].changes).toEqual([
			[
				0,

				1,

				[
					{
						cellKind: 2,

						eol: "\n",

						handle: 3,

						internalMetadata: { executionOrder: 1 },

						language: "python",

						metadata: { tags: ["t"] },

						outputs: [],

						source: ["print(1)"],

						uri: "file:///a.ipynb",
					},
				],
			],
		]);

		expect(EventArg.value.rawEvents[6]).toEqual({
			index: 0,

			kind: 8,

			outputs: [
				{
					items: [{ mime: "text/plain", valueBytes: "aGk=" }],

					metadata: {},

					outputId: "o1",
				},
			],
		});

		expect(EventArg.value.rawEvents[7]).toEqual({
			append: false,

			index: 0,

			kind: 9,

			outputId: "o1",

			outputItems: [{ mime: "text/plain", valueBytes: "aGk=" }],
		});

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:notebook:document-changed",
			),
		).toBe(true);
	});

	it("resynchronizes edits made before attach until the ext host knows the document", async () => {
		SetNativeRPC(false);

		InstallFakeDOM();

		const { Calls } = InstallFakeTauri();

		const { Emit, Model } = CreateModel(3);

		InstallFakeServices({
			Notebook: {
				getNotebookTextModels: () => [Model],
			},

			URI: CreateFakeURI(),
		});

		const Bridge = CreateFakeBridge();

		await InstallNotebooks({ Register: Bridge.Register });

		await Flush();

		expect(
			CocoonNotify(Calls, "ExtHostNotebookDocuments$acceptModelChanged"),
		).toHaveLength(0);

		Emit({ rawEvents: [{ index: 0, kind: 10 }], versionId: 4 });

		await Flush();

		Emit({ rawEvents: [{ index: 0, kind: 10 }], versionId: 5 });

		await Flush();

		await Bridge.Emit("sky://notebook/opened", {
			uri: "file:///a.ipynb",

			viewType: "jupyter",
		});

		await Flush();

		Emit({ rawEvents: [{ index: 0, kind: 10 }], versionId: 6 });

		await Flush();

		const Changed = CocoonNotify(
			Calls,

			"ExtHostNotebookDocuments$acceptModelChanged",
		);

		expect(Changed).toHaveLength(4);

		for (const Index of [0, 1, 2]) {
			const EventArg = Changed[Index].params[1][1];

			expect(EventArg.value.rawEvents).toHaveLength(1);

			expect(EventArg.value.rawEvents[0].kind).toBe(1);

			expect(EventArg.value.rawEvents[0].changes[0][0]).toBe(0);

			expect(EventArg.value.rawEvents[0].changes[0][1]).toBe(1000000000);

			expect(EventArg.value.rawEvents[0].changes[0][2]).toHaveLength(1);
		}

		expect(Changed[0].params[1][1].value.versionId).toBe(4);

		expect(Changed[1].params[1][1].value.versionId).toBe(5);

		expect(Changed[2].params[1][1].value.versionId).toBe(5);

		const Incremental = Changed[3].params[1][1];

		expect(Incremental.value.versionId).toBe(6);

		expect(Incremental.value.rawEvents).toEqual([{ index: 0, kind: 10 }]);
	});

	it("forwards editor properties and DOM fallback commands only in the fallback", async () => {
		SetNativeRPC(false);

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

		let SelectionListener: (() => void) | undefined;

		const Editor = {
			getId: () => "ed1",

			getSelections: () => [{ end: 4, start: 1 }],

			getViewModel: () => ({
				notebookDocument: {
					uri: { toString: () => "file:///a.ipynb" },
				},
			}),

			onDidChangeSelection: (Handler: () => void) => {
				SelectionListener = Handler;

				return { dispose: vi.fn() };
			},

			onDidChangeVisibleRanges: () => ({ dispose: vi.fn() }),

			visibleRanges: [{ end: 2, start: 0 }],
		};

		InstallFakeServices({
			Notebook: {
				getNotebookTextModel: () => undefined,

				getNotebookTextModels: () => [],
			},

			NotebookEditor: {
				listNotebookEditors: () => [Editor],
			},

			URI: CreateFakeURI(),
		});

		const Bridge = CreateFakeBridge();

		await InstallNotebooks({ Register: Bridge.Register });

		await Bridge.Emit("sky://notebook/opened", {
			uri: "file:///a.ipynb",

			viewType: "jupyter",
		});

		SelectionListener?.();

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
					selections: [{ end: 4, start: 1 }],
				},
			},
		]);

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:notebook:editor-properties-changed",
			),
		).toBe(true);

		Document.Dispatch("cel:notebook:close", { uri: "file:///a.ipynb" });

		Document.Dispatch("cel:notebook:kernel-source-actions", {
			handle: "k1",
		});

		Document.Dispatch("cel:notebook:variables", {
			handle: "k1",

			uri: "file:///a.ipynb",
		});

		Document.Dispatch("cel:notebook:post-renderer-message", {
			editorId: "ed1",

			message: { text: "hi" },

			rendererId: "r1",
		});

		Document.Dispatch("cel:notebook:save", { uri: "file:///a.ipynb" });

		await Flush();

		expect(
			MethodCalls(Calls, "sky:notebook:closed").some(
				(Call) => Call.params[0].uri === "file:///a.ipynb",
			),
		).toBe(true);

		expect(
			MethodCalls(Calls, "sky:notebook:provideKernelSourceActions").some(
				(Call) => Call.params[0] === "k1",
			),
		).toBe(true);

		expect(
			MethodCalls(Calls, "sky:notebook:provideVariables").some(
				(Call) =>
					Call.params[0] === "k1" &&
					Call.params[2] === "file:///a.ipynb",
			),
		).toBe(true);

		expect(
			MethodCalls(Calls, "sky:notebook:postRendererMessage").some(
				(Call) =>
					Call.params[0] === "ed1" &&
					Call.params[1] === "r1" &&
					Call.params[2].text === "hi",
			),
		).toBe(true);

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "window" &&
					Event.Type === "cel:notebook:kernel-source-actions-result",
			),
		).toBe(true);

		expect(
			Calls.some(
				(Call) =>
					Call.Command === "DispatchFrontendCommand" &&
					Call.Args.Command === "trySaveNotebook",
			),
		).toBe(false);
	});

	it("yields every ext-host notebook relay to stock under native extension-host RPC", async () => {
		SetNativeRPC(true);

		const { Dispatched, Document } = InstallFakeDOM();

		const { Calls } = InstallFakeTauri();

		let SelectionListener: (() => void) | undefined;

		const { Emit, Model } = CreateModel(0);

		const Editor = {
			getId: () => "ed1",

			getSelections: () => [{ end: 4, start: 1 }],

			getViewModel: () => ({
				notebookDocument: {
					uri: { toString: () => "file:///a.ipynb" },
				},
			}),

			onDidChangeSelection: (Handler: () => void) => {
				SelectionListener = Handler;

				return { dispose: vi.fn() };
			},

			onDidChangeVisibleRanges: () => ({ dispose: vi.fn() }),

			visibleRanges: [],
		};

		InstallFakeServices({
			Notebook: {
				getNotebookTextModel: () => Model,

				getNotebookTextModels: () => [Model],
			},

			NotebookEditor: {
				listNotebookEditors: () => [Editor],
			},

			URI: CreateFakeURI(),
		});

		const Bridge = CreateFakeBridge();

		await InstallNotebooks({ Register: Bridge.Register });

		expect(Array.from(Bridge.Channels.keys())).toEqual(LifecycleChannels);

		await Bridge.Emit("sky://notebook/opened", {
			uri: "file:///a.ipynb",

			viewType: "jupyter",
		});

		SelectionListener?.();

		Emit({ rawEvents: [{ index: 0, kind: 10 }], versionId: 1 });

		Document.Dispatch("cel:notebook:close", { uri: "file:///a.ipynb" });

		Document.Dispatch("cel:notebook:kernel-source-actions", {
			handle: "k1",
		});

		Document.Dispatch("cel:notebook:variables", {
			handle: "k1",

			uri: "file:///a.ipynb",
		});

		Document.Dispatch("cel:notebook:post-renderer-message", {
			editorId: "ed1",

			rendererId: "r1",
		});

		await Flush();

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

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:notebook:editor-properties-changed",
			),
		).toBe(true);

		expect(Calls).toHaveLength(0);
	});
});

describe("notebook bridge cross-package contracts", () => {
	it("Mountain helpers keep only the live Mountain-origin notebook owners", () => {
		for (const Token of [
			"CloseNotebook::Fn",

			"PostRendererMessage::Fn",

			"ProvideKernelSourceActions::Fn",

			"ProvideVariables::Fn",

			"HydrateNotebookFromEnvironment::Fn",

			"SaveNotebook::Fn",

			"NotebookModelAddData::Fn",

			"NotifyExtHost::Fn",
		]) {
			expect(MainThreadNotebooks, Token).toContain(Token);
		}

		for (const Removed of [
			"EmitNotebookEditorProperties",

			"EmitNotebookDocumentChanged",

			'"sky://notebook/editor-properties-changed"',

			'"sky://notebook/document-changed"',

			"NotebookKernelRegistered",

			"ProjectExecution",

			"CellIndexForHandle",
		]) {
			expect(MainThreadNotebooks, Removed).not.toContain(Removed);
		}

		for (const Token of [
			"ExtHostNotebook$acceptDocumentAndEditorsDelta",

			"NotebookModelAddData::Fn",

			"NotifyExtHost::Fn",

			'"addedDocuments"',

			"sky://notebook/opened",
		]) {
			expect(NotebookProvider, Token).toContain(Token);
		}

		for (const Token of [
			"IsNativeExtensionHostRPC()",

			"NativeExtensionHostOwnsNotebooks",

			"ExtHostNotebookDocuments$acceptModelChanged",

			"ExtHostNotebookEditors$acceptEditorPropertiesChanged",

			"NotebookCellsChangeKind.Output",

			"NotebookCellsChangeKind.OutputItem",

			"outputItems",

			"versionId: VersionID",

			"NotebookOpenedHas",
		]) {
			expect(InstallNotebooksSource, Token).toContain(Token);
		}

		for (const Removed of [
			"__CEL_NOTEBOOK_KERNELS__",

			"BuildKernelObject",

			"ApplyNotebookOutputEvents",

			"BindKernelService",

			"DispatchEffect",

			"trySaveNotebook",
		]) {
			expect(InstallNotebooksSource, Removed).not.toContain(Removed);
		}

		for (const Live of [
			"NotebookOpened",

			"NotebookClosed",

			"NotebookCellStatusBar",
		]) {
			expect(CommonSkyEvent, Live).toContain(Live);
		}

		for (const Removed of [
			"NotebookEditorPropertiesChanged",

			"NotebookDocumentChanged",

			"NotebookKernelRegistered",

			"NotebookKernelUpdated",

			"NotebookKernelRemoved",

			"NotebookKernelAffinity",
		]) {
			expect(CommonSkyEvent, Removed).not.toContain(Removed);
		}
	});

	it("Cocoon normalizes notebook output buffers for kinds 8/9 and kind-1 cells", () => {
		for (const Marker of [
			"Copy.kind === 8",

			"Copy.kind === 9",

			"Copy.outputItems",

			"NormalizeNotebookItem(Item)",
		]) {
			expect(ReverseNotebook, Marker).toContain(Marker);
		}

		for (const Marker of [
			"Event.kind !== 1",

			"await NormalizeNotebookItem(Item)",

			'ProxyOf(State, "ExtHostNotebookDocuments").$acceptModelChanged(',
		]) {
			expect(ReverseNotebook, Marker).toContain(Marker);
		}
	});
});
