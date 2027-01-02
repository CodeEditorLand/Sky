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
 * - `WebviewCreate` parks the create descriptor (never a fake webview) when
 *   `openWebview` is unavailable or throws; a later set-html/reveal retries
 *   materialisation and replays the cached HTML. Under native extension-host
 *   RPC the panel/view/custom-editor/serializer registration handlers return
 *   after their DOM relay and never register a second workbench object.
 * - Custom editors dispatch the `webview.customEditor.*` effect family
 *   (`create`, `resolve`, `dispose`, `save`, `saveAs`, `undo`, `redo`,
 *   `revert`, `disposeEdits`, `resolveOutline`, `resolveNavigation`,
 *   `revealSymbol`, `revealRange`, `captureViewState`, `restoreViewState`,
 *   `releaseViewState`, `disposeNavigation`) through `DispatchFrontendCommand`
 *   and keep a lightweight `ICustomEditorModel`; Mountain's `Webview` effect
 *   routes the same family and `CustomEditorProvider` emits
 *   `sky://editor/apply-text-edits` (cross-package source contract checks;
 *   the workbench custom-editor service is not executed).
 * - The lightweight `ICustomEditorModel` takes a custom-document backup
 *   through the `webview.customEditor.backup` effect whenever the document is
 *   dirty (and registers as an `IWorkingCopy` with `__CEL_SERVICES__.WorkingCopy`
 *   when exposed), exposes the returned id as `backupId`, reports `canHotExit`
 *   once a backup succeeded and treats a document restored from a `backupId` as
 *   dirty until saved or reverted.
 * - Providers advertising `capabilities.supportsOutline` get a
 *   workbench-compatible `outline` on the resolved input, resolved through
 *   `webview.customEditor.resolveOutline` and updated from Mountain's
 *   `outline` snapshots; providers advertising
 *   `capabilities.supportsNavigation` get an `ICustomTextEditorNavigation`
 *   installed after `webview.customEditor.resolveNavigation` and forward
 *   reveal/view-state/dispose through `webview.customEditor.*` effects.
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

import { GlobalProviderRegistrationBroker } from "@codeeditorland/common/Generated/ProviderRegistration/ProviderRegistration.js";
import { beforeEach, describe, expect, it, vi } from "vitest";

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

const WebViewRoot = path.join(
	LandRoot,

	"Element",

	"Sky",

	"Source",

	"Function",

	"Sky",

	"Bridge",

	"InstallWebView",
);

/** Concatenated source of the decomposed `InstallWebView` leaves. */
const ReadWebViewLeaves = (Directory: string): string =>
	fs
		.readdirSync(Directory, { withFileTypes: true })
		.map((Entry) =>
			Entry.isDirectory()
				? ReadWebViewLeaves(path.join(Directory, Entry.name))
				: fs.readFileSync(path.join(Directory, Entry.name), "utf8"),
		)
		.join("\n");

const Webview = ReadWebViewLeaves(WebViewRoot);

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

beforeEach(() => {
	GlobalProviderRegistrationBroker.Clear();
});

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

			"backup",

			"resolveOutline",

			"resolveNavigation",

			"revealSymbol",

			"revealRange",

			"captureViewState",

			"restoreViewState",

			"releaseViewState",

			"disposeNavigation",
		]) {
			expect(Webview, Effect).toContain(`webview.customEditor.${Effect}`);

			expect(WebviewEffect, Effect).toContain(
				`webview.customEditor.${Effect}`,
			);
		}

		expect(Webview).toContain("ICustomEditorService");

		expect(Webview).toContain("canHotExit");

		expect(Webview).toContain("ExtHostCustomEditors$createCustomDocument");

		expect(Webview).toContain("DispatchFrontendCommand");

		expect(CustomEditorProvider).toContain("BackupIdentifier");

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

	Options?: {
		BackupID?: string;

		BackupReply?: string;

		WorkingCopy?: boolean;
	},
) => {
	const { Document } = InstallFakeDOM();

	const Resolvers: any[] = [];

	const Focus = vi.fn();

	const RegisteredWorkingCopies: any[] = [];

	const WorkingCopyDispose = vi.fn();

	const RegisterWorkingCopy = vi.fn((WorkingCopy: any) => {
		RegisteredWorkingCopies.push(WorkingCopy);

		return { dispose: WorkingCopyDispose };
	});

	InstallFakeServices({
		...(Options?.WorkingCopy
			? { WorkingCopy: { registerWorkingCopy: RegisterWorkingCopy } }
			: {}),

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

	const BackupReply = Options?.BackupReply ?? "backup-1";

	const Invoke = vi.fn(async (Command: string, Args?: any) => {
		Calls.push({ Args, Command });

		if (
			Command === "MountainIPCInvoke" &&
			Args?.method === "cocoon:request"
		) {
			const [Method] = Args.params ?? [];

			if (Method === "ExtHostCustomEditors$backup") return BackupReply;
		}

		if (Command === "DispatchFrontendCommand") {
			const Effect = Args?.Command ?? Args?.command;

			if (Effect === "webview.customEditor.resolveOutline") return true;

			if (Effect === "webview.customEditor.resolveNavigation")
				return {
					selection: {
						endColumn: 4,

						endLineNumber: 1,

						startColumn: 1,

						startLineNumber: 1,
					},
				};

			if (Effect === "webview.customEditor.backup") return BackupReply;

			if (Effect === "webview.customEditor.create")
				return { editable: true };

			if (
				Effect === "webview.customEditor.captureViewState" ||
				Effect === "webview.customEditor.revealRange" ||
				Effect === "webview.customEditor.resolve" ||
				Effect === "webview.customEditor.revealSymbol" ||
				Effect === "webview.customEditor.restoreViewState" ||
				Effect === "webview.customEditor.releaseViewState" ||
				Effect === "webview.customEditor.disposeNavigation"
			)
				return null;
		}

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
		backupId: Options?.BackupID,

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

	const Effects = (Effect: string): any[] =>
		Calls.filter(
			(Call) =>
				Call.Command === "DispatchFrontendCommand" &&
				(Call.Args?.Command ?? Call.Args?.command) === Effect,
		).map((Call) => Call.Args?.Argument ?? Call.Args?.argument);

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
		BackupReply,

		Bridge,

		Calls,

		Document,

		Effects,

		Focus,

		Invoke,

		MakeInput,

		Notifications,

		RegisterWorkingCopy,

		RegisteredWorkingCopies,

		Requests,

		Resolvers,

		ViewType,

		WorkingCopyDispose,
	};
};

describe("custom editor outline and navigation wiring", () => {
	it("installs a workbench-compatible outline, resolves it through Mountain, and applies Mountain snapshots", async () => {
		const { Document, Effects, MakeInput, Resolvers } =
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

		expect(Effects("webview.customEditor.resolveOutline")).toEqual([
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

		expect(Effects("webview.customEditor.revealSymbol")).toEqual([
			{
				handle: expect.any(String),

				preserveFocus: true,

				symbol: 1,

				version: 3,

				viewType: "test.customEditor",
			},
		]);

		// A symbol from an earlier version is ignored (no reveal request).
		const BeforeSecond = Effects(
			"webview.customEditor.revealSymbol",
		).length;

		await Input.outline.revealSymbol(
			{ id: 99, kind: 6, name: "Stale" },

			false,

			BeforeReveal,
		);

		expect(Effects("webview.customEditor.revealSymbol")).toHaveLength(
			BeforeSecond,
		);

		Subscription.dispose();
	});

	it("installs ICustomTextEditorNavigation for text providers and forwards reveal/view-state/dispose through Mountain effects", async () => {
		const { Document, Effects, Focus, MakeInput, Resolvers } =
			await InstallCustomEditorHarness({ supportsNavigation: true });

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

		expect(Effects("webview.customEditor.resolveNavigation")).toEqual([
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

		expect(Effects("webview.customEditor.captureViewState")).toEqual([
			{
				handle: expect.any(String),

				stateID: 0,

				viewType: "test.customEditor",
			},
		]);

		await Flush();

		State.dispose();

		await Flush();

		expect(Effects("webview.customEditor.restoreViewState")).toEqual([
			{
				handle: expect.any(String),

				stateID: 0,

				viewType: "test.customEditor",
			},
		]);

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

		expect(Effects("webview.customEditor.revealRange")).toEqual([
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

		// A cancelled reveal token skips the effect call and the focus.
		await Input.navigation.revealRange(
			{
				endColumn: 5,

				endLineNumber: 4,

				startColumn: 1,

				startLineNumber: 4,
			},

			undefined,

			false,

			{ isCancellationRequested: true },
		);

		expect(Effects("webview.customEditor.revealRange")).toHaveLength(1);

		expect(Focus).toHaveBeenCalledTimes(1);

		Input.navigation.dispose();

		expect(Effects("webview.customEditor.disposeNavigation")).toEqual([
			{
				handle: expect.any(String),

				viewType: "test.customEditor",
			},
		]);
	});

	it("does not install outline or navigation when the provider lacks the capabilities", async () => {
		const { Effects, MakeInput, Resolvers } =
			await InstallCustomEditorHarness({});

		const Input = MakeInput();

		await Resolvers[0]!.resolveWebview(Input);

		await Flush();

		expect(Input.outline).toBeUndefined();

		expect(Input.navigation).toBeUndefined();

		expect(Effects("webview.customEditor.resolveOutline")).toHaveLength(0);

		expect(Effects("webview.customEditor.resolveNavigation")).toHaveLength(
			0,
		);
	});
});

describe("custom editor backup and hot-exit", () => {
	it("takes a backup when dirty and exposes backupId/canHotExit", async () => {
		const { Document, Effects, MakeInput, Requests, Resolvers, ViewType } =
			await InstallCustomEditorHarness({});

		const Input = MakeInput();

		await Resolvers[0]!.resolveWebview(Input);

		await Flush();

		const Model = (globalThis as any).__CEL_CUSTOM_EDITOR_MODELS__.get(
			"file:///workspace/sample.custom@@@" + ViewType,
		);

		expect(Model).toBeDefined();

		expect(Model.isDirty()).toBe(false);

		expect(Model.backupId).toBeUndefined();

		expect(Model.canHotExit).toBe(false);

		Document.Dispatch("cel:editor:applyEdits", {
			dirty: true,

			editID: 1,

			edits: [],

			label: "Edit",

			phase: "Edited",

			uri: "file:///workspace/sample.custom",

			viewType: ViewType,
		});

		await Flush();

		expect(Effects("webview.customEditor.backup")).toEqual([
			{
				resource: "file:///workspace/sample.custom",

				viewType: ViewType,
			},
		]);

		expect(Model.isDirty()).toBe(true);

		expect(Model.backupId).toBe("backup-1");

		expect(Model.canHotExit).toBe(true);

		expect(Effects("webview.customEditor.save")).toHaveLength(0);

		Document.Dispatch("cel:editor:applyEdits", {
			dirty: false,

			edits: [],

			phase: "Saved",

			uri: "file:///workspace/sample.custom",

			viewType: ViewType,
		});

		expect(Model.isDirty()).toBe(false);

		expect(Model.canHotExit).toBe(true);
	});

	it("passes a restored backupId back to $createCustomDocument and stays dirty until saved", async () => {
		const { Document, Effects, MakeInput, Requests, Resolvers, ViewType } =
			await InstallCustomEditorHarness(
				{},

				{ BackupID: "restored-1", BackupReply: "backup-2" },
			);

		const Input = MakeInput();

		await Resolvers[0]!.resolveWebview(Input);

		await Flush();

		expect(Effects("webview.customEditor.create")).toEqual([
			{
				backupId: "restored-1",

				resource: "file:///workspace/sample.custom",

				untitledDocumentData: null,

				viewType: ViewType,
			},
		]);

		const Model = (globalThis as any).__CEL_CUSTOM_EDITOR_MODELS__.get(
			"file:///workspace/sample.custom@@@" + ViewType,
		);

		expect(Model.isDirty()).toBe(true);

		expect(Effects("webview.customEditor.backup")).toHaveLength(1);

		expect(Model.backupId).toBe("backup-2");

		expect(Model.canHotExit).toBe(true);

		Document.Dispatch("cel:editor:applyEdits", {
			dirty: false,

			edits: [],

			phase: "Saved",

			uri: "file:///workspace/sample.custom",

			viewType: ViewType,
		});

		expect(Model.isDirty()).toBe(false);
	});

	it("registers as IWorkingCopy when WorkingCopy is exposed and serves backup meta from the Mountain effect", async () => {
		const {
			Document,
			Effects,
			MakeInput,
			RegisterWorkingCopy,
			RegisteredWorkingCopies,
			Resolvers,
			ViewType,
			WorkingCopyDispose,
		} = await InstallCustomEditorHarness(
			{},
			{ BackupReply: "tracked-1", WorkingCopy: true },
		);

		const Input = MakeInput();

		await Resolvers[0]!.resolveWebview(Input);

		await Flush();

		expect(RegisterWorkingCopy).toHaveBeenCalledTimes(1);

		const Model = RegisteredWorkingCopies[0];

		expect(Model.typeId).toBe("");

		expect(Model.resource.scheme).toBe("vscode-custom-editor");

		expect(Model.resource.authority).toBe("test-customeditor");

		expect(JSON.parse(Model.resource.query)).toEqual({
			authority: "",

			fragment: "",

			path: "file:///workspace/sample.custom",

			query: "",

			scheme: "file",
		});

		expect(Model.isModified()).toBe(false);

		// The tracker owns scheduling: an edit fires onDidChangeContent but does
		// not call the backup effect by itself.
		let ContentChanges = 0;

		Model.onDidChangeContent(() => {
			ContentChanges += 1;
		});

		Document.Dispatch("cel:editor:applyEdits", {
			dirty: true,

			editID: 1,

			edits: [],

			label: "Edit",

			phase: "Edited",

			uri: "file:///workspace/sample.custom",

			viewType: ViewType,
		});

		await Flush();

		expect(ContentChanges).toBe(1);

		expect(Effects("webview.customEditor.backup")).toHaveLength(0);

		const Backup = await Model.backup({ isCancellationRequested: false });

		expect(Effects("webview.customEditor.backup")).toEqual([
			{
				resource: "file:///workspace/sample.custom",

				viewType: ViewType,
			},
		]);

		expect(Backup.meta.backupId).toBe("tracked-1");

		expect(Backup.meta.viewType).toBe(ViewType);

		expect(Backup.meta.editorResource.scheme).toBe("file");

		expect(Backup.meta.webview.options).toEqual({});

		expect(Model.backupId).toBe("tracked-1");

		expect(Model.canHotExit).toBe(true);

		Model.dispose();

		expect(WorkingCopyDispose).toHaveBeenCalledTimes(1);
	});
});

describe("webview panel create fallback and native ownership", () => {
	it("keeps a pending create when openWebview is unavailable and materialises on a later set-html", async () => {
		const { Dispatched } = InstallFakeDOM();

		(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ = new Map();

		InstallFakeServices({});

		const Bridge = CreateFakeBridge();

		await InstallWebView({
			ApplyHTMLToWebView: (_View: any, HTML: string) => HTML,

			Invoke: vi.fn(async () => undefined),

			Register: Bridge.Register,
		});

		const Handle = "panel-pending";

		await Bridge.Emit("sky://webview/create", {
			handle: Handle,

			options: {},

			title: "Pending",

			viewType: "test.pending",
		});

		const HandleRegistry = (globalThis as any)
			.__CEL_WEBVIEW_VIEWS_BY_HANDLE__;

		expect(HandleRegistry.has(Handle)).toBe(false);

		expect(
			(globalThis as any).__CEL_WEBVIEW_PENDING_CREATES__.has(Handle),
		).toBe(true);

		await Bridge.Emit("sky://webview/set-html", {
			handle: Handle,

			html: "<html>pending</html>",
		});

		expect(HandleRegistry.has(Handle)).toBe(false);

		const SetHtml = vi.fn();

		const OpenWebview = vi.fn(() => ({
			onWillDispose: vi.fn(),

			webview: { onMessage: vi.fn(), setHtml: SetHtml },
		}));

		InstallFakeServices({
			EditorGroups: { getGroups: vi.fn(() => []) },

			WebviewPanels: { openWebview: OpenWebview },
		});

		await Bridge.Emit("sky://webview/set-html", {
			handle: Handle,

			html: "<html>materialised</html>",
		});

		expect(OpenWebview).toHaveBeenCalledTimes(1);

		expect(SetHtml).toHaveBeenCalledWith("<html>materialised</html>");

		expect(HandleRegistry.has(Handle)).toBe(true);

		expect(
			(globalThis as any).__CEL_WEBVIEW_PENDING_CREATES__.has(Handle),
		).toBe(false);

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:webview:set-html",
			),
		).toBe(true);

		InstallFakeServices(null);
	});

	it("parks no placeholder webview when openWebview throws", async () => {
		InstallFakeDOM();

		(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ = new Map();

		InstallFakeServices({
			WebviewPanels: {
				openWebview: vi.fn(() => {
					throw new Error("boom");
				}),
			},
		});

		const Bridge = CreateFakeBridge();

		await InstallWebView({
			ApplyHTMLToWebView: (_View: any, HTML: string) => HTML,

			Invoke: vi.fn(async () => undefined),

			Register: Bridge.Register,
		});

		await Bridge.Emit("sky://webview/create", {
			handle: "panel-throws",

			options: {},

			title: "Throws",

			viewType: "test.throws",
		});

		expect(
			(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__.has(
				"panel-throws",
			),
		).toBe(false);

		expect(
			(globalThis as any).__CEL_WEBVIEW_PENDING_CREATES__.get(
				"panel-throws",
			)?.ViewType,
		).toBe("test.throws");

		InstallFakeServices(null);
	});

	it("yields panel, view, custom-editor and serializer registration under native extension-host RPC", async () => {
		const { Dispatched } = InstallFakeDOM();

		(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ = new Map();

		(globalThis as any).__LAND_EXTHOST_NATIVE_RPC__ = true;

		try {
			const OpenWebview = vi.fn();

			const RegisterView = vi.fn();

			const RegisterResolver = vi.fn();

			const RegisterCapabilities = vi.fn();

			InstallFakeServices({
				CustomEditor: {
					registerCustomEditorCapabilities: RegisterCapabilities,
				},

				Editor: {
					activeEditor: null,

					onDidActiveEditorChange: vi.fn(() => ({
						dispose: vi.fn(),
					})),
				},

				EditorGroups: {
					getGroup: vi.fn(() => ({ focus: vi.fn() })),

					getGroups: vi.fn(() => []),
				},

				WebviewPanels: {
					openWebview: OpenWebview,

					registerResolver: RegisterResolver,
				},

				WebviewViews: { register: RegisterView },
			});

			const Bridge = CreateFakeBridge();

			await InstallWebView({
				ApplyHTMLToWebView: (_View: any, HTML: string) => HTML,

				Invoke: vi.fn(async () => undefined),

				Register: Bridge.Register,
			});

			await Bridge.Emit("sky://webview/create", {
				handle: "panel-native",

				options: {},

				title: "Native",

				viewType: "test.native",
			});

			await Bridge.Emit("sky://webview/registerView", {
				handle: 11,

				viewId: "view.native",
			});

			await Bridge.Emit("sky://webview/registerCustomEditor", {
				capabilities: { supportsOutline: true },

				handle: "editor.native",

				options: {},

				selector: [],

				viewType: "editor.native",
			});

			await Bridge.Emit("sky://webview/registerSerializer", {
				viewType: "serializer.native",
			});

			expect(OpenWebview).not.toHaveBeenCalled();

			expect(RegisterView).not.toHaveBeenCalled();

			expect(RegisterResolver).not.toHaveBeenCalled();

			expect(RegisterCapabilities).not.toHaveBeenCalled();

			expect(
				(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__.has(
					"panel-native",
				),
			).toBe(false);

			expect(
				(globalThis as any).__CEL_WEBVIEW_PENDING_CREATES__.has(
					"panel-native",
				),
			).toBe(false);

			for (const Type of [
				"cel:webview:registerView",

				"cel:webview:registerCustomEditor",

				"cel:webview:registerSerializer",
			]) {
				expect(
					Dispatched.some(
						(Event) =>
							Event.Target === "document" && Event.Type === Type,
					),

					Type,
				).toBe(true);
			}
		} finally {
			delete (globalThis as any).__LAND_EXTHOST_NATIVE_RPC__;

			InstallFakeServices(null);
		}
	});
});
