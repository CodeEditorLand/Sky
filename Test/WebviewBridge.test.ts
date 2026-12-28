/**
 * # Sky/Test/WebviewBridge.test.ts: behavior tests for the webview bridge installer.
 *
 * @module Test/WebviewBridge
 *
 * ## Contract
 *
 * - `InstallWebView` registers the webview panel/view/custom-editor channels
 *   and is the sole owner of the `cel:webview:message` relay.
 * - `WebviewPostMessage` decodes base64 `buffers` into `ArrayBuffer`s, revives
 *   `$$vscode_array_buffer_reference$$` placeholders in the JSON message,
 *   posts the message with its transfer list into the parked webview, and
 *   relays `cel:webview:post-message`.
 * - `WebviewMessage` posts the legacy `{ method, panelID, params }` message to
 *   the parked panel and relays `cel:webview:message`.
 * - `WebviewCreate` / `WebviewReveal` honor the payload's 0-based `viewColumn`
 *   (mapped to the workbench editor group) and `preserveFocus`.
 * - Custom editors dispatch the `webview.customEditor.*` effect family
 *   (`create`, `resolve`, `dispose`, `save`, `saveAs`, `undo`, `redo`,
 *   `revert`, `disposeEdits`) through `DispatchFrontendCommand` and keep a
 *   lightweight `ICustomEditorModel` (`canHotExit` false); Mountain's
 *   `Webview` effect routes the same family and `CustomEditorProvider` emits
 *   `sky://editor/apply-text-edits` (cross-package source contract checks;
 *   the workbench custom-editor service is not executed).
 * - Providers advertising `capabilities.supportsOutline` get a
 *   workbench-compatible `outline` on the resolved input, resolved through
 *   `ExtHostCustomEditors$resolveCustomEditorOutline` and updated from
 *   Mountain's `outline` snapshots; providers advertising
 *   `capabilities.supportsNavigation` get an `ICustomTextEditorNavigation`
 *   installed after `ExtHostCustomEditors$resolveCustomTextEditorNavigation`
 *   and forward reveal/view-state/dispose to the mapped Cocoon routes.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - The parked webview is a fake object with `postMessage`; the real iframe
 *   and message-port plumbing are not executed.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it, vi } from "vitest";

import InstallWebView from "../Source/Function/Sky/Bridge/InstallWebView.js";

import {
	CreateFakeBridge,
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

const Webview = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallWebView.ts",
);

const WebviewEffect = ReadTree(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/Webview",
);

const CustomEditorProvider = Read(
	"Element/Mountain/Configuration/Source/Environment/Workspace/CustomEditorProvider.rs",
);

const Install = async () => {

	const { Dispatched } = InstallFakeDOM();

	const PostMessage = vi.fn();

	const WebviewHandle = { postMessage: PostMessage };

	(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ = new Map([
		[7, { webview: WebviewHandle }],
	]);

	const Invoke = vi.fn(async () => undefined);

	const Bridge = CreateFakeBridge();

	await InstallWebView({
		ApplyHTMLToWebView: (_View: any, HTML: string) => HTML,

		Invoke,

		Register: Bridge.Register,
	});

	return { Bridge, Dispatched, Invoke, PostMessage, WebviewHandle };
};

describe("webview bridge behavior", () => {
	it("registers the webview channels", async () => {
		const { Bridge } = await Install();

		for (const Channel of [
			"sky://webview/create",

			"sky://webview/set-html",

			"sky://webview/post-message",

			"sky://webview/message",

			"sky://webview/registerView",

			"sky://webview/unregisterView",

			"sky://webview/reveal",

			"sky://webview/dispose",

			"sky://webview/registerCustomEditor",

			"sky://webview/unregisterCustomEditor",

			"sky://webview/registerSerializer",

			"sky://webview/unregisterSerializer",
		]) {
			expect(Bridge.Channels.has(Channel), Channel).toBe(true);
		}
	});

	it("opens and reveals panels in the requested editor group with preserveFocus", async () => {
		InstallFakeDOM();

		const Overlay = {
			onMessage: vi.fn(),

			setHtml: vi.fn(),
		};

		const OpenWebview = vi.fn((..._Args: any[]) => ({
			onWillDispose: vi.fn(),

			webview: Overlay,
		}));

		const RevealWebview = vi.fn();

		const Groups = [
			{ id: { groupId: 1 }, index: 0 },

			{ id: { groupId: 2 }, index: 1 },
		];

		InstallFakeServices({
			EditorGroups: { getGroups: vi.fn(() => Groups) },

			WebviewPanels: {
				openWebview: OpenWebview,

				revealWebview: RevealWebview,
			},
		});

		const Bridge = CreateFakeBridge();

		await InstallWebView({
			ApplyHTMLToWebView: (_View: any, HTML: string) => HTML,

			Invoke: vi.fn(async () => undefined),

			Register: Bridge.Register,
		});

		await Bridge.Emit("sky://webview/create", {
			handle: "panel-1",

			iconPath: null,

			options: {},

			preserveFocus: false,

			title: "Panel",

			viewColumn: 1,

			viewType: "test.panel",
		});

		expect(OpenWebview).toHaveBeenCalledTimes(1);

		expect(OpenWebview.mock.calls[0]![4]).toEqual({
			group: { groupId: 2 },

			preserveFocus: false,
		});

		await Bridge.Emit("sky://webview/reveal", {
			handle: "panel-1",

			preserveFocus: true,

			viewColumn: 0,
		});

		expect(RevealWebview).toHaveBeenCalledWith(
			expect.objectContaining({ webview: Overlay }),

			{ groupId: 1 },

			true,
		);

		InstallFakeServices(null);
	});

	it("decodes base64 buffers and revives array-buffer placeholders for postMessage", async () => {
		const { Bridge, Dispatched, PostMessage } = await Install();

		await Bridge.Emit("sky://webview/post-message", {
			buffers: ["AQID"],

			handle: 7,

			message: JSON.stringify({
				buf: {
					$$vscode_array_buffer_reference$$: true,

					index: 0,

					view: { byteLength: 3, byteOffset: 0, type: 2 },
				},
			}),
		});

		expect(PostMessage).toHaveBeenCalledTimes(1);

		const [Message, Transfer] = PostMessage.mock.calls[0]!;

		expect(Message.buf).toBeInstanceOf(Uint8Array);

		expect(Array.from(Message.buf)).toEqual([1, 2, 3]);

		expect(Transfer).toHaveLength(1);

		expect(Transfer[0]).toBeInstanceOf(ArrayBuffer);

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:webview:post-message",
			),
		).toBe(true);
	});

	it("posts the legacy webview message and relays cel:webview:message", async () => {
		const { Bridge, Dispatched, PostMessage } = await Install();

		await Bridge.Emit("sky://webview/message", {
			method: "webview.postMessage",

			panelID: 7,

			params: { text: "hello" },
		});

		expect(PostMessage).toHaveBeenCalledWith({ text: "hello" });

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:webview:message" &&
					(Event.Detail as any)?.panelID === 7 &&
					(Event.Detail as any)?.method === "webview.postMessage",
			),
		).toBe(true);
	});
});

describe("custom editor effect family contracts", () => {
	it("Sky and Mountain route the same webview.customEditor.* effects", () => {
		for (const Effect of [
			"create",

			"resolve",

			"dispose",

			"save",

			"saveAs",

			"undo",

			"redo",

			"revert",

			"disposeEdits",
		]) {
			expect(Webview, Effect).toContain(`webview.customEditor.${Effect}`);

			expect(WebviewEffect, Effect).toContain(
				`webview.customEditor.${Effect}`,
			);
		}

		expect(Webview).toContain("ICustomEditorService");

		expect(Webview).toContain("canHotExit");

		expect(Webview).toContain("DispatchFrontendCommand");

		expect(CustomEditorProvider).toContain("sky://editor/apply-text-edits");
	});
});

/**
 * Builds a fake custom-editor registration + resolve harness: captures the
 * resolver passed to `WebviewPanels.registerResolver` and answers the Cocoon
 * reverse-route requests the outline/navigation wiring issues.
 */
const InstallCustomEditorHarness = async (
	Capabilities: Record<string, boolean>,
) => {

	const { Document } = InstallFakeDOM();

	const Resolvers: any[] = [];

	const Focus = vi.fn();

	InstallFakeServices({
		CustomEditor: {
			models: { add: vi.fn(async () => ({ dispose: vi.fn() })) },

			registerCustomEditorCapabilities: vi.fn(() => ({
				dispose: vi.fn(),
			})),
		},

		Editor: {
			activeEditor: null,

			onDidActiveEditorChange: vi.fn(() => ({ dispose: vi.fn() })),
		},

		EditorGroups: { getGroup: vi.fn(() => ({ focus: Focus })) },

		WebviewPanels: {
			registerResolver: vi.fn((Resolver: any) => {
				Resolvers.push(Resolver);

				return { dispose: vi.fn() };
			}),
		},
	} satisfies Record<string, unknown>);

	const Calls: Array<{ Args: any; Command: string }> = [];

	const Invoke = vi.fn(async (Command: string, Args?: any) => {
		Calls.push({ Args, Command });

		if (
			Command === "MountainIPCInvoke" &&
			Args?.method === "cocoon:request"
		) {
			const [Method] = Args.params ?? [];

			if (Method === "ExtHostCustomEditors$resolveCustomEditorOutline")

				return true;

			if (
				Method ===
				"ExtHostCustomEditors$resolveCustomTextEditorNavigation"
			)

				return {
					selection: {
						endColumn: 4,

						endLineNumber: 1,

						startColumn: 1,

						startLineNumber: 1,
					},
				};

			if (
				Method ===
				"ExtHostCustomEditors$captureCustomTextEditorViewState"
			)

				return true;
		}

		if (Command === "DispatchFrontendCommand") return { editable: true };

		return undefined;
	});

	const Bridge = CreateFakeBridge();

	await InstallWebView({
		ApplyHTMLToWebView: (_View: any, HTML: string) => HTML,

		Invoke,

		Register: Bridge.Register,
	});

	const ViewType = "test.customEditor";

	await Bridge.Emit("sky://webview/registerCustomEditor", {
		capabilities: Capabilities,

		handle: ViewType,

		options: {},

		selector: [],

		viewType: ViewType,
	});

	const MakeInput = (): any => ({
		getTitle: () => "Custom Editor",

		group: 1,

		isDisposed: () => false,

		onWillDispose: vi.fn(() => ({ dispose: vi.fn() })),

		resource: { toString: () => "file:///workspace/sample.custom" },

		state: undefined,

		viewType: ViewType,

		webview: {
			contentOptions: {},

			onMessage: vi.fn(() => ({ dispose: vi.fn() })),

			options: {},

			setHtml: vi.fn(),
		},
	});

	const Requests = (Method: string): any[] =>
		Calls.filter(
			(Call) =>
				Call.Command === "MountainIPCInvoke" &&
				Call.Args?.method === "cocoon:request" &&
				Call.Args?.params?.[0] === Method,
		).map((Call) => Call.Args.params[1]);

	const Notifications = (Method: string): any[] =>
		Calls.filter(
			(Call) =>
				Call.Command === "MountainIPCInvoke" &&
				Call.Args?.method === "cocoon:notify" &&
				Call.Args?.params?.[0] === Method,
		).map((Call) => Call.Args.params[1]);

	return {
		Bridge,

		Calls,

		Document,

		Focus,

		Invoke,

		MakeInput,

		Notifications,

		Requests,

		Resolvers,

		ViewType,
	};
};

describe("custom editor outline and navigation wiring", () => {
	it("installs a workbench-compatible outline, resolves it through Cocoon, and applies Mountain snapshots", async () => {
		const { Document, MakeInput, Requests, Resolvers } =
			await InstallCustomEditorHarness({ supportsOutline: true });

		expect(Resolvers).toHaveLength(1);

		const Input = MakeInput();

		await Resolvers[0]!.resolveWebview(Input);

		await Flush();

		expect(
			Input.outline,

			"outline installed on CustomEditorInput",
		).toBeDefined();

		expect(typeof Input.outline.onDidChange).toBe("function");

		expect(typeof Input.outline.revealSymbol).toBe("function");

		expect(
			Requests("ExtHostCustomEditors$resolveCustomEditorOutline"),
		).toEqual([
			{
				handle: expect.any(String),

				resource: "file:///workspace/sample.custom",

				viewType: "test.customEditor",
			},
		]);

		let Changes = 0;

		const Subscription = Input.outline.onDidChange(() => {
			Changes += 1;
		});

		Document.Dispatch("cel:editor:applyEdits", {
			dirty: false,

			edits: [],

			outline: {
				active: 1,

				symbols: [
					{
						children: [{ id: 1, kind: 6, name: "Child" }],

						id: 0,

						kind: 5,

						name: "Root",
					},
				],

				version: 3,
			},

			phase: "Resolved",

			uri: "file:///workspace/sample.custom",

			viewType: "test.customEditor",
		});

		expect(Input.outline.symbols).toHaveLength(1);

		expect(
			Input.outline.allSymbols.map((Symbol: any) => Symbol.name),
		).toEqual(["Root", "Child"]);

		expect(Input.outline.activeSymbol?.name).toBe("Child");

		expect(Changes).toBe(1);

		const BeforeReveal = vi.fn();

		await Input.outline.revealSymbol(
			Input.outline.allSymbols[1],

			true,

			BeforeReveal,
		);

		expect(BeforeReveal).toHaveBeenCalledTimes(1);

		expect(
			Requests("ExtHostCustomEditors$revealCustomEditorOutlineSymbol"),
		).toEqual([
			{
				handle: expect.any(String),

				preserveFocus: true,

				symbol: 1,

				version: 3,

				viewType: "test.customEditor",
			},
		]);

		// A symbol from an earlier version is ignored (no reveal request).
		const BeforeSecond = Requests(
			"ExtHostCustomEditors$revealCustomEditorOutlineSymbol",
		).length;

		await Input.outline.revealSymbol(
			{ id: 99, kind: 6, name: "Stale" },

			false,

			BeforeReveal,
		);

		expect(
			Requests("ExtHostCustomEditors$revealCustomEditorOutlineSymbol"),
		).toHaveLength(BeforeSecond);

		Subscription.dispose();
	});

	it("installs ICustomTextEditorNavigation for text providers and forwards reveal/view-state/dispose", async () => {
		const {
			Document,
			Focus,
			MakeInput,
			Notifications,
			Requests,
			Resolvers,
		} = await InstallCustomEditorHarness({ supportsNavigation: true });

		const Input = MakeInput();

		await Resolvers[0]!.resolveWebview(Input);

		expect(
			Input.navigation,

			"navigation installed on CustomEditorInput",
		).toBeDefined();

		expect(Input.outline).toBeUndefined();

		expect(Input.navigation.selection).toEqual({
			endColumn: 4,

			endLineNumber: 1,

			startColumn: 1,

			startLineNumber: 1,
		});

		expect(
			Requests("ExtHostCustomEditors$resolveCustomTextEditorNavigation"),
		).toEqual([
			{
				handle: expect.any(String),

				resource: "file:///workspace/sample.custom",

				viewType: "test.customEditor",
			},
		]);

		let SelectionChanges = 0;

		Input.navigation.onDidChangeSelection(() => {
			SelectionChanges += 1;
		});

		Document.Dispatch("cel:editor:applyEdits", {
			edits: [],

			phase: "Resolved",

			selection: {
				endColumn: 8,

				endLineNumber: 3,

				startColumn: 2,

				startLineNumber: 3,
			},

			uri: "file:///workspace/sample.custom",

			viewType: "test.customEditor",
		});

		expect(Input.navigation.selection).toEqual({
			endColumn: 8,

			endLineNumber: 3,

			startColumn: 2,

			startLineNumber: 3,
		});

		expect(SelectionChanges).toBe(1);

		const State = Input.navigation.captureViewState();

		expect(
			Requests("ExtHostCustomEditors$captureCustomTextEditorViewState"),
		).toHaveLength(1);

		await Flush();

		State.dispose();

		await Flush();

		expect(
			Requests("ExtHostCustomEditors$restoreCustomTextEditorViewState"),
		).toHaveLength(1);

		await Input.navigation.revealRange(
			{
				endColumn: 5,

				endLineNumber: 4,

				startColumn: 1,

				startLineNumber: 4,
			},

			{
				endColumn: 5,

				endLineNumber: 4,

				startColumn: 1,

				startLineNumber: 4,
			},

			false,
		);

		expect(
			Requests("ExtHostCustomEditors$revealCustomTextEditorRange"),
		).toEqual([
			{
				handle: expect.any(String),

				preserveFocus: false,

				range: {
					endColumn: 5,

					endLineNumber: 4,

					startColumn: 1,

					startLineNumber: 4,
				},

				selection: {
					endColumn: 5,

					endLineNumber: 4,

					startColumn: 1,

					startLineNumber: 4,
				},

				viewType: "test.customEditor",
			},
		]);

		expect(Focus).toHaveBeenCalledTimes(1);

		Input.navigation.dispose();

		expect(
			Notifications(
				"ExtHostCustomEditors$disposeCustomTextEditorNavigation",
			),
		).toHaveLength(1);
	});

	it("does not install outline or navigation when the provider lacks the capabilities", async () => {
		const { MakeInput, Requests, Resolvers } =
			await InstallCustomEditorHarness({});

		const Input = MakeInput();

		await Resolvers[0]!.resolveWebview(Input);

		await Flush();

		expect(Input.outline).toBeUndefined();

		expect(Input.navigation).toBeUndefined();

		expect(
			Requests("ExtHostCustomEditors$resolveCustomEditorOutline"),
		).toHaveLength(0);

		expect(
			Requests("ExtHostCustomEditors$resolveCustomTextEditorNavigation"),
		).toHaveLength(0);
	});
});
