/**
 * # Sky/Test/WorkbenchUI.test.ts: static wiring gate for quick input, decorations, test adapters and BrowserProxy
 *
 * @module Test/WorkbenchUI
 *
 * ## Contract
 *
 * - `InstallUIRequests` drives live ext-host quick input by long-polling
 *   `quickInput.poll` over `cocoon:request`, opens one-shot/live pickers and
 *   input boxes through `__CEL_SERVICES__.QuickInput`, validates through
 *   `quickInput.validate`, resolves through `quickInput.resolveShow` /
 *   `quickInput.resolveInput`, sends `quickInput.*` events via `cocoon:notify`,
 *   and registers the dedicated `sky://quickpick/hide` and
 *   `sky://input-box/hide` hide/dispose channels.
 * - `InstallTasksAndDecorations` registers one `IDecorationsService` provider
 *   (`Decorations`/`DecorationsService`) that batches through
 *   `decorations.provide`, maps the reply to `{ weight, bubble, tooltip,
 *   letter, color }`, refreshes on `sky://decorations/changed`, and forwards
 *   editor decoration create/dispose to `registerDecorationType` /
 *   `removeDecorationType` (behavior-tested through the installer leaves).
 * - `InstallTests` registers each controller with
 *   `ITestService.registerTestController`, resolves `ITestProfileService`
 *   (`TestProfileService`/`TestProfiles`) and `ITestResultService`
 *   (`TestResultService`/`TestResults`), forwards the run/refresh/sync/
 *   profile/expand/related-code calls to the `test.*` Cocoon reverse routes
 *   plus `onTestRunStarted` / `onTestRunEnded` / `onTestResult`, revives every
 *   `TestsDiffOp` code, forwards the workbench cancel event through Mountain's
 *   standalone `cancelExtensionTestRun` effect (with a direct Cocoon fallback),
 *   and subscribes to every test channel through the `SkyEvent` catalog names.
 * - `BrowserProxy` installs `window.__MOUNTAIN_PROXY__` (available, services,
 *   invoke, mountain, request, notify), marks
 *   `land:browserproxy:proxy:installed`, loads the workbench bundle, and
 *   probes the proxy after load.
 * - Installer depth: `InstallEditorAndOutput.OutputHide` closes the Output
 *   view via `IViewsService.closeView("workbench.panel.output")`. Search is not
 *   a Sky bridge: Mountain's Rust search host boundary owns `file`-scheme
 *   file/text search through the Rest `MountainSearchService` provider owner
 *   gate (`Element/Rest/Configuration/Source/Rewrite/Search/Service.ts`).
 * - `InstallDeadChannelListeners` defers service-dependent calls made before
 *   `__CEL_SERVICES__` is populated through the shared readiness gate and
 *   retries them on `cel:services-ready`.
 * - Installer depth: `InstallEditorOperations` mirrors the five
 *   `sky://editor/inset-*` channels into `cel:editor:inset-*` DOM events and
 *   relays inset messages/dispose plus data-channel and link-presentation
 *   rules to Cocoon; AI settings search is not bridged in Sky (stock
 *   `MainThreadAiSettingsSearch` and `ExtHostAiSettingsSearch` own the
 *   ext-host flow).
 * - Bridge depth: `InstallComments` registers one bridge comment controller
 *   per Mountain controller through the exposed `ICommentService`
 *   (`Comment`/`CommentService` in `CELExposeAccessor`), feeds snapshots
 *   through `updateComments`, seeds from `__CEL_COMMENTS_SEED__`/
 *   `cel:comments:seed` and forwards the active thread; `InstallEditorOperations`
 *   paints editor inset view zones through the exposed `IWebviewService`
 *   (`Webview`/`WebviewService`); `InstallUIRequests` handles `sky://quickpick/hide` and
 *   `sky://input-box/hide` (`hide()` keeps the session, `dispose()` removes it)
 *   with the dead forward-compat alias listeners removed.
 * - Message actions: `ShowMessage` keeps the offered action order, `WindowUI`
 *   returns the selected action's numeric `handle` (or `null` on dismissal),
 *   and `InstallUIRequests` resolves the dialog once.
 * - Dialog options: `WindowUI` emits `sky://dialog/open`/`save` with
 *   `{ nonce, args }`, `UserInterfaceProvider` sends the dialog DTO options to
 *   Sky first, `InstallSimpleRelays` maps the options onto
 *   `IFileDialogService` with the native fallback, renders modal notifications
 *   through `Dialog.prompt`, and generic-request `ShowOpenDialog`/
 *   `ShowSaveDialog` reply `URIComponents` (or `null`).
 * - Test follow-ups: the test Range uses the exposed `Range` service and
 *   TestProvider sidecar runs are handled.
 * - Ack shapes: `WindowDialogs::SaveAll` replies the boolean `true` (matching
 *   `$saveAll`'s `Promise<boolean>`) and `ShowOpenDialog` replies `null` when
 *   cancelled.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - The quick-input hide/dispose, decoration provider/channel, dead-channel
 *   readiness and dialog mapping tests drive the real Sky installers over the
 *   in-memory fake bridge and fake services; the remaining suites keep targeted
 *   negative source controls and
 *   cross-package wiring assertions for flows owned by tests elsewhere: test
 *   adapters (`TestingBridge*.test.ts`), progress cancellation
 *   (`Progress.test.ts`, `TerminalBridge.test.ts`), comments
 *   (`CommentsBridge.test.ts`) and test sidecars (`TestingNativeYield.test.ts`).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it, vi } from "vitest";

import InstallUIRequests from "../Source/Function/Sky/Bridge/InstallUIRequests.js";
import CreateDecorationRuntime from "../Source/Function/Sky/Bridge/InstallTasksAndDecorations/Function/CreateDecorationRuntime.js";
import RegisterDecorationChannels from "../Source/Function/Sky/Bridge/InstallTasksAndDecorations/Function/Register/RegisterDecorationChannels.js";
import RegisterDecorationsProvider from "../Source/Function/Sky/Bridge/InstallTasksAndDecorations/Function/Decoration/RegisterDecorationsProvider.js";
import InstallDeadChannelListeners from "../Source/Function/Sky/Bridge/InstallDeadChannelListeners.js";
import InstallSimpleRelays from "../Source/Function/Sky/Bridge/InstallSimpleRelays.js";
import {
	CreateFakeBridge,
	CreateFakeURI,
	Flush,
	InstallFakeDOM,
	InstallFakeServices,
	InstallFakeTauri,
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

const UIRequests = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallUIRequests.ts",
);

/** Concatenated source of the decomposed installers' leaves under `<Relative>/`. */
const ReadTypeScriptTree = (Relative: string): string => {
	const Files: string[] = [];

	const Tree = path.join(LandRoot, Relative);

	if (fs.existsSync(Tree) && fs.statSync(Tree).isDirectory()) {
		const Walk = (Dir: string): void => {
			for (const Entry of fs.readdirSync(Dir, { withFileTypes: true })) {
				const At = path.join(Dir, Entry.name);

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

const EditorAndOutput = ReadTypeScriptTree(
	"Element/Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput",
);

const EditorOperations = ReadTypeScriptTree(
	"Element/Sky/Source/Function/Sky/Bridge/InstallEditorOperations",
);

const ExposeAccessor = Read(
	"Element/Rest/Configuration/Source/Rewrite/Program/Payload/CELExposeAccessor.ts",
);

const WorkbenchSource = Read(
	"Element/Sky/Source/Workbench/BrowserProxy/Workbench.ts",
);

const ShowMessage = [
	Read(
		"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Protocol/GenericRequest/WindowDialogs/Dialog/ShowMessage.rs",
	),

	Read(
		"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Protocol/GenericRequest/WindowDialogs/Dialog/ShowMessage/ActionHandle.rs",
	),
].join("\n");

const WindowUI = ReadTree(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/WindowUI",
);

const UserInterfaceProvider = [
	Read(
		"Element/Mountain/Configuration/Source/Environment/Interface/UserInterfaceProvider.rs",
	),

	Read(
		"Element/Mountain/Configuration/Source/Environment/Interface/UserInterfaceProvider/Contract/ImplProvider.rs",
	),

	Read(
		"Element/Mountain/Configuration/Source/Environment/Interface/UserInterfaceProvider/Dialogs/ShowOpenDialogNative.rs",
	),
].join("\n");

const ShowOpenDialog = [
	Read(
		"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Protocol/GenericRequest/WindowDialogs/Dialog/ShowOpenDialog.rs",
	),

	Read(
		"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Protocol/GenericRequest/WindowDialogs/Dialog/ShowOpenDialog/Options_Of.rs",
	),

	Read(
		"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Protocol/GenericRequest/WindowDialogs/Dialog/ShowOpenDialog/Filters_Of.rs",
	),

	Read(
		"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Protocol/GenericRequest/WindowDialogs/Dialog/ShowOpenDialog/Properties_Of.rs",
	),
].join("\n");

const ShowSaveDialog = Read(
	"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Protocol/GenericRequest/WindowDialogs/Dialog/ShowSaveDialog.rs",
);

const SaveAllAck = Read(
	"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Protocol/GenericRequest/WindowDialogs/Document/SaveAll.rs",
);

const ShowOpenDialogAck = Read(
	"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Protocol/GenericRequest/WindowDialogs/Dialog/ShowOpenDialog.rs",
);

afterEach(() => {
	InstallFakeServices(null);

	delete (globalThis as any).__CEL_DECORATION_PROVIDER__;
});

describe("Sky workbench UI wiring", () => {
	it("quick input polls Cocoon and drives QuickInput sessions", () => {
		expect(UIRequests).toContain('"quickInput.poll"');

		expect(UIRequests).toContain('"quickInput.resolveShow"');

		expect(UIRequests).toContain('"quickInput.resolveInput"');

		expect(UIRequests).toContain('"quickInput.validate"');

		expect(UIRequests).toContain('"cocoon:request"');

		expect(UIRequests).toContain('"cocoon:notify"');

		expect(UIRequests).toContain("QuickInputService");

		expect(UIRequests).toContain("createQuickPick");

		expect(UIRequests).toContain("createInputBox");

		for (const Hide of ["sky://quickpick/hide", "sky://input-box/hide"]) {
			expect(UIRequests, Hide).toContain(`"${Hide}"`);
		}
	});

	it("registers one Extensions decoration provider and forwards decoration channels", async () => {
		InstallFakeDOM();

		let Provider: any;

		const CodeEditor = {
			registerDecorationType: vi.fn(),

			removeDecorationType: vi.fn(),
		};

		const Tauri = InstallFakeTauri((Command: string, Args: any) => {
			if (
				Command === "MountainIPCInvoke" &&
				Args?.params?.[0] === "decorations.provide"
			) {
				return { "1": [true, "changed", "M", { id: "charts.blue" }] };
			}

			return undefined;
		});

		InstallFakeServices({
			CodeEditor,

			Decorations: {
				registerDecorationsProvider: vi.fn((Next: any) => {
					Provider = Next;

					return { dispose: vi.fn() };
				}),
			},

			URI: CreateFakeURI(),
		});

		const Runtime = CreateDecorationRuntime(false);

		expect(RegisterDecorationsProvider(Runtime)).toBe(true);

		expect(Provider?.label).toBe("Extensions");

		const Decoration = await Provider.provideDecorations(
			(CreateFakeURI().parse as any)("file:///a.ts"),

			undefined,
		);

		expect(Decoration).toEqual({
			bubble: true,

			color: "charts.blue",

			letter: "M",

			tooltip: "changed",

			weight: 10,
		});

		expect(
			Tauri.Calls.some(
				(Call: any) =>
					Call.Command === "MountainIPCInvoke" &&
					Call.Args?.params?.[0] === "decorations.provide",
			),
		).toBe(true);

		const { Emit, Register } = CreateFakeBridge();

		await RegisterDecorationChannels(Register, Runtime);

		await Emit("sky://decoration/createTextEditorDecorationType", {
			key: "ext-1",

			options: { color: "red" },
		});

		expect(CodeEditor.registerDecorationType).toHaveBeenCalledWith(
			"ext",

			"ext-1",

			{ color: "red" },
		);

		await Emit("sky://decoration/disposeTextEditorDecorationType", {
			key: "ext-1",
		});

		expect(CodeEditor.removeDecorationType).toHaveBeenCalledWith("ext-1");

		const Listener = vi.fn();

		Provider.onDidChange(Listener);

		await Emit("sky://decorations/changed", { resources: ["file:///a"] });

		expect(Listener).toHaveBeenCalledTimes(1);

		expect(Listener.mock.calls[0]![0]).toHaveLength(1);
	});

	it("installs the Mountain proxy over the host invoke seam and maps request/notify", async () => {
		InstallFakeDOM();

		const Tauri = InstallFakeTauri((_Command: string, _Args: any) => ({
			ok: true,
		}));

		const Bag = { Probe: true };

		InstallFakeServices(Bag);

		vi.resetModules();

		await import("../Source/Workbench/BrowserProxy/Services/Proxy.js");

		const Proxy = (globalThis as any).window.__MOUNTAIN_PROXY__;

		expect(Proxy).toBeDefined();

		expect(Proxy.available).toBe(true);

		expect(Proxy.services()).toBe(Bag);

		expect(await Proxy.invoke("host:command", { a: 1 })).toEqual({
			ok: true,
		});

		expect(Tauri.Calls).toContainEqual({
			Args: { a: 1 },

			Command: "host:command",
		});

		await Proxy.mountain("M", [1]);

		expect(Tauri.Calls.at(-1)).toEqual({
			Args: { method: "M", params: [1] },

			Command: "MountainIPCInvoke",
		});

		await Proxy.request("cocoon.method", { q: 1 });

		expect(Tauri.Calls.at(-1)?.Command).toBe("MountainIPCInvoke");

		expect(Tauri.Calls.at(-1)?.Args?.params?.[0]).toBe("cocoon.method");

		await Proxy.notify("cocoon.notify", { n: 1 });

		expect(Tauri.Calls.at(-1)?.Args?.params?.[0]).toBe("cocoon.notify");

		// CallHost resolves undefined rather than throwing when no host invoke exists.
		delete (globalThis as any).window.__TAURI_INTERNALS__;

		expect(await Proxy.invoke("missing:host", {})).toBeUndefined();
	});

	it("keeps the BrowserProxy workbench bundle URL and telemetry marks", () => {
		expect(WorkbenchSource).toContain(
			'const WorkbenchURL = "/vs/code/browser/workbench/workbench.js";',
		);

		expect(WorkbenchSource).toContain(
			"TelemetryEvents.MarkBrowserProxyWorkbenchStart",
		);

		expect(WorkbenchSource).toContain(
			"TelemetryEvents.MarkBrowserProxyWorkbenchLoaded",
		);

		expect(WorkbenchSource).toContain(
			"TelemetryEvents.MarkBrowserProxyProxyProbe",
		);

		expect(WorkbenchSource).toContain(
			"TelemetryEvents.MarkBrowserProxyWorkbenchError",
		);

		expect(WorkbenchSource).toContain("TelemetryAttributes.Available");
	});

	it("installer depth covers OutputHide", () => {
		for (const Token of [
			"OutputHide",

			"workbench.panel.output",

			"closeView",
		]) {
			expect(EditorAndOutput, Token).toContain(Token);
		}
	});

	it("defers workspace trust updates until cel:services-ready and applies them when services appear", async () => {
		const { Window } = InstallFakeDOM();

		const Services: Record<string, any> = {};

		InstallFakeServices(Services);

		const { Emit, Register } = CreateFakeBridge();

		await InstallDeadChannelListeners({
			GetServices: () => Services,

			Register,

			SetOrUpdateEntry: vi.fn(),
		});

		await Emit("sky://workspace/trustChanged", { trusted: true });

		expect((globalThis as any).__CEL_WORKSPACE_TRUSTED__).toBe(true);

		const Trust = { setWorkspaceTrust: vi.fn() };

		expect(Trust.setWorkspaceTrust).not.toHaveBeenCalled();

		Services["WorkspaceTrust"] = Trust;

		Window.Dispatch("cel:services-ready");

		expect(Trust.setWorkspaceTrust).toHaveBeenCalledWith(true);

		delete (globalThis as any).__CEL_WORKSPACE_TRUSTED__;
	});

	it("installer depth covers insets and data channels", () => {
		for (const Event of [
			"SkyEvent.EditorInsetCreated",

			"SkyEvent.EditorInsetDisposed",

			"SkyEvent.EditorInsetMessage",

			"SkyEvent.EditorInsetSetHTML",

			"SkyEvent.EditorInsetSetOptions",
		]) {
			expect(EditorOperations, Event).toContain(Event);
		}

		for (const Token of [
			"cel:editor:inset-created",

			"cel:editor:inset-from-webview",

			"ExtHostEditorInsets$onDidReceiveMessage",

			"ExtHostEditorInsets$onDidDispose",

			"ExtHostDataChannels$onDidReceiveData",

			"ExtHostDataChannels$acceptLinkPresentationRules",

			"DataChannelService",

			"LinkPresentationService",

			"cel:data-channel:send",
		]) {
			expect(EditorOperations, Token).toContain(Token);
		}
	});

	it("insets paint through the exposed IWebviewService", () => {
		for (const Token of [
			"Webview: Resolve(InstantiationService, IWebviewService)",

			"WebviewService: Resolve(InstantiationService, IWebviewService)",
		]) {
			expect(ExposeAccessor, Token).toContain(Token);
		}

		for (const Token of [
			"WebviewService",

			"createWebviewElement",

			"changeViewZones",

			"addZone",

			"removeZone",

			"afterLineNumber",

			"heightInLines",

			"enableFindWidget: false",

			"setHtml",

			"postMessage",

			"ExtHostEditorInsets$onDidReceiveMessage",
		]) {
			expect(EditorOperations, Token).toContain(Token);
		}
	});

	it("hides live quick-input sessions and disposes removed ones through the hide channels", async () => {
		InstallFakeDOM();

		const Picker = {
			activeItems: [] as any[],

			busy: false,

			buttons: [] as any[],

			dispose: vi.fn(),

			hide: vi.fn(),

			items: [] as any[],

			onDidAccept: vi.fn(),

			onDidChangeActive: vi.fn(),

			onDidChangeSelection: vi.fn(),

			onDidChangeValue: vi.fn(),

			onDidHide: vi.fn(),

			onDidTriggerButton: vi.fn(),

			onDidTriggerItemButton: vi.fn(),

			placeholder: "",

			selectedItems: [] as any[],

			show: vi.fn(),

			title: "",

			value: "",
		};

		const Box = {
			busy: false,

			dispose: vi.fn(),

			hide: vi.fn(),

			onDidAccept: vi.fn(),

			onDidChangeValue: vi.fn(),

			onDidHide: vi.fn(),

			onDidTriggerButton: vi.fn(),

			password: false,

			placeholder: "",

			prompt: "",

			show: vi.fn(),

			title: "",

			value: "",
		};

		InstallFakeServices({
			QuickInput: {
				createInputBox: vi.fn(() => Box),

				createQuickPick: vi.fn(() => Picker),
			},

			URI: CreateFakeURI(),
		});

		const { Emit, Register } = CreateFakeBridge();

		await InstallUIRequests({
			Register,

			ResolveUIRequest: vi.fn(async () => undefined),

			ShowNotification: vi.fn(),
		});

		await Emit("sky://quickpick/show", {
			id: 21,

			title: "Pick",

			type: "quickPick",

			visible: false,
		});

		// Hide keeps the live session so a later update can show it again.
		await Emit("sky://quickpick/hide", {
			dispose: false,

			id: 21,

			type: "quickPick",

			visible: false,
		});

		expect(Picker.hide).toHaveBeenCalledTimes(1);

		expect(Picker.dispose).not.toHaveBeenCalled();

		// Dispose removes the session after calling dispose on the widget.
		await Emit("sky://quickpick/hide", {
			dispose: true,

			id: 21,

			type: "quickPick",

			visible: false,
		});

		expect(Picker.dispose).toHaveBeenCalledTimes(1);

		// Input boxes share the hide/dispose handler and accept a wrapped payload.
		await Emit("sky://input-box/show", {
			id: 22,

			title: "Name",

			type: "inputBox",

			visible: false,
		});

		await Emit("sky://input-box/hide", {
			Payload: { dispose: false, id: 22 },
		});

		expect(Box.hide).toHaveBeenCalledTimes(1);

		expect(Box.dispose).not.toHaveBeenCalled();

		await Emit("sky://input-box/hide", { dispose: true, sessionID: 22 });

		expect(Box.dispose).toHaveBeenCalledTimes(1);

		// A disposed session no longer receives hide calls.
		await Emit("sky://quickpick/hide", { id: 21, type: "quickPick" });

		expect(Picker.hide).toHaveBeenCalledTimes(1);
	});

	it("keeps Mountain message action handle ordering wired", () => {
		for (const Marker of [
			"pub(crate) fn Fn(Items:&[Value], Selected:&str) -> Option<u64> {",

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

			"crate::RPC::CocoonService::Protocol::GenericRequest::WindowDialogs::Dialog::ShowMessage::ActionHandle::Fn(",

			"Some(Handle) => Ok(json!(Handle)),",

			"None => Ok(json!(null)),",
		]) {
			expect(WindowUI, Marker).toContain(Marker);
		}

		// The Sky side of message options and action normalization is behavior-tested
		// in `UIRequestsLive.test.ts` and `AlertFallback.test.ts`.
	});

	it("maps dialog options onto the workbench file dialog and resolves the request", async () => {
		InstallFakeDOM();

		const FileDialog = {
			showOpenDialog: vi.fn(async () => [
				(CreateFakeURI().file as any)("/a.ts"),
			]),

			showSaveDialog: vi.fn(async () =>
				(CreateFakeURI().file as any)("/b.ts"),
			),
		};

		InstallFakeServices({ FileDialog, URI: CreateFakeURI() });

		const Tauri = InstallFakeTauri(() => undefined);

		const { Emit, Register } = CreateFakeBridge();

		await InstallSimpleRelays({ Register });

		await Emit("sky://dialog/open", {
			Payload: {
				args: [
					{
						filters: { Files: ["ts"] },

						properties: ["multiSelections"],

						title: "Open",
					},
				],
			},

			RequestIdentifier: "req-open",
		});

		await Flush(16);

		expect(FileDialog.showOpenDialog).toHaveBeenCalledTimes(1);

		const Open = FileDialog.showOpenDialog.mock.calls[0]![0] as any;

		expect(Open.title).toBe("Open");

		expect(Open.filters).toEqual([{ extensions: ["ts"], name: "Files" }]);

		expect(Open.canSelectMany).toBe(true);

		expect(Tauri.Calls).toContainEqual({
			Args: { RequestID: "req-open", Result: ["/a.ts"] },

			Command: "ResolveUIRequest",
		});

		await Emit("sky://dialog/save", {
			args: [{ title: "Save" }],

			nonce: "req-save",
		});

		await Flush(16);

		expect(FileDialog.showSaveDialog).toHaveBeenCalledTimes(1);

		expect(Tauri.Calls).toContainEqual({
			Args: { RequestID: "req-save", Result: "/b.ts" },

			Command: "ResolveUIRequest",
		});
	});

	it("keeps the Mountain dialog DTO mapping and message options wired", () => {
		for (const Marker of [
			'"Window.ShowOpenDialog" => "sky://dialog/open",',

			'"Window.ShowSaveDialog" => "sky://dialog/save",',

			'"Window.ShowInputBox" => "sky://input-box/show",',

			'json!({ "nonce": Nonce, "args": Args })',
		]) {
			expect(WindowUI, Marker).toContain(Marker);
		}

		for (const Marker of [
			"SkyEvent::Enum::DialogOpen.AsStr(),",

			"SkyEvent::Enum::DialogSave.AsStr(),",

			"Base.FilterList",
		]) {
			expect(UserInterfaceProvider, Marker).toContain(Marker);
		}

		for (const Marker of [
			"pub(crate) fn Fn(Params:&Value) -> &Value {",

			"pub(crate) fn Fn(Options:&Value) -> Option<Vec<FileFilter::DTOFileFilter>> {",

			'.get("properties")',

			"OpenDialog::DTOOpenDialog",

			"crate::VSCode::base::common::uri::URI::file::Fn(",
		]) {
			expect(ShowOpenDialog, Marker).toContain(Marker);
		}

		for (const Marker of [
			"SaveDialog::DTOSaveDialog",

			"crate::VSCode::base::common::uri::URI::file::Fn(",

			"URIComponents",
		]) {
			expect(ShowSaveDialog, Marker).toContain(Marker);
		}

	});

	it("save-all and open-dialog acks keep their shapes", () => {
		for (const Marker of [
			"super::super::super::FileSystem::Ok::Fn(",

			"&json!(true))",

			'"includeUntitled": super::super::super::Parameters::Flag::Fn(&Params, "includeUntitled", 0)',
		]) {
			expect(SaveAllAck, Marker).toContain(Marker);
		}

		for (const Marker of [
			"Ok(Some(Paths)) => {",

			"super::super::super::FileSystem::Ok::Fn(RequestID, &json!(URIs))",

			"FileSystem::Ok::Fn(RequestID, &Value::Null)",
		]) {
			expect(ShowOpenDialogAck, Marker).toContain(Marker);
		}
	});
});
