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
 *   `removeDecorationType`.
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
 * - Installer depth: `InstallSearch` fans out one `search:findFiles`
 *   call per include glob per folder, and `InstallEditorAndOutput.OutputHide`
 *   closes the Output view via `IViewsService.closeView("workbench.panel.output")`.
 * - `InstallDeadChannelListeners` defers service-dependent calls made before
 *   `__CEL_SERVICES__` is populated through the shared readiness gate and
 *   retries them on `cel:services-ready`.
 * - Installer depth: `InstallEditorOperations` mirrors the five
 *   `sky://editor/inset-*` channels into `cel:editor:inset-*` DOM events and
 *   relays inset messages/dispose plus data-channel and link-presentation
 *   rules to Cocoon; `InstallSearch` registers the bridge
 *   `IAiSettingsSearchService` provider, dispatches `startAISettingsSearch`
 *   and forwards `sky://aiSettingsSearch/result` to `handleSearchResult`.
 * - Bridge depth: `InstallComments` registers one bridge comment controller
 *   per Mountain controller through the exposed `ICommentService`
 *   (`Comment`/`CommentService` in `CELExposeAccessor`), feeds snapshots
 *   through `updateComments`, seeds from `__CEL_COMMENTS_SEED__`/
 *   `cel:comments:seed` and forwards the active thread; `InstallEditorOperations`
 *   paints editor inset view zones through the exposed `IWebviewService`
 *   (`Webview`/`WebviewService`); `InstallSearch` forwards AI settings-search
 *   cancellation; `InstallUIRequests` handles `sky://quickpick/hide` and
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
 * - Static source inspection only; it does not execute the bridge or the
 *   workbench.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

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

const TasksAndDecorations = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations.ts",
);

const Tests = Read("Element/Sky/Source/Function/Sky/Bridge/InstallTests.ts");

const Search = Read("Element/Sky/Source/Function/Sky/Bridge/InstallSearch.ts");

const EditorAndOutput = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput.ts",
);

const EditorOperations = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallEditorOperations.ts",
);

const Comments = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallComments.ts",
);

const ExposeAccessor = Read(
	"Element/Rest/Configuration/Source/Rewrite/Program/Payload/CELExposeAccessor.ts",
);

const ProxySource = Read(
	"Element/Sky/Source/Workbench/BrowserProxy/Services/Proxy.ts",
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

const SimpleRelays = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallSimpleRelays.ts",
);

const NotificationSource = Read(
	"Element/Sky/Source/Function/Sky/Bridge/Notification.ts",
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

	it("decorations register a provider and forward editor decoration types", () => {
		expect(TasksAndDecorations).toContain("registerDecorationsProvider");

		expect(TasksAndDecorations).toContain("DecorationsService");

		expect(TasksAndDecorations).toContain("decorations.provide");

		expect(TasksAndDecorations).toContain('"sky://decorations/changed"');

		expect(TasksAndDecorations).toContain("onDidChange");

		expect(TasksAndDecorations).toContain("provideDecorations");

		expect(TasksAndDecorations).toContain("weight: 10");

		expect(TasksAndDecorations).toContain("registerDecorationType");

		expect(TasksAndDecorations).toContain("removeDecorationType");
	});

	it("test adapters forward every run/refresh/profile route", () => {
		expect(Tests).toContain("registerTestController");

		expect(Tests).toContain("BuildTestController");

		for (const Route of [
			"test.runTests",

			"test.startContinuousRun",

			"test.refreshTests",

			"test.syncTests",

			"test.configureRunProfile",

			"test.expandTest",

			"test.getRelatedCode",

			"test.poll",
		]) {
			expect(Tests, Route).toContain(`"${Route}"`);
		}

		for (const Event of [
			"onTestRunStarted",

			"onTestRunEnded",

			"onTestResult",
		]) {
			expect(Tests, Event).toContain(`ForwardToWorkbench("${Event}"`);
		}

		expect(Tests).toContain("TestService");

		for (const Service of [
			"TestProfileService",

			"TestProfiles",

			"TestResultService",

			"TestResults",
		]) {
			expect(Tests, Service).toContain(Service);
		}

		for (const Method of [
			"createLiveResult",

			"getResult",

			"addProfile",

			"updateProfile",

			"removeProfile",

			"publishDiff",
		]) {
			expect(Tests, Method).toContain(Method);
		}

		for (const Token of [
			"ReviveDiffOp",

			"onDidCancelTestRun",

			"cancelExtensionTestRun",

			"ExtHostTesting$cancelExtensionTestRun",

			"RequestWithCorrelation",
		]) {
			expect(Tests, Token).toContain(Token);
		}

		// Continuous and one-shot test runs forward the workbench cancellation
		// token so a cancelled token emits the Mountain Cancel envelope.
		expect(Tests).toContain(
			"startContinuousRun: async (Requests: unknown, Token: unknown)",
		);

		expect(Tests).toContain(
			"runTests: async (Requests: unknown, Token: unknown)",
		);

		expect(Tests).toContain("Token: Token as CancellationTokenLike");

		for (const Channel of [
			"TestsControllerCreated",

			"TestsCoverage",

			"TestsDiff",

			"TestsProfile",

			"TestsProfileRemoved",

			"TestsProfileUpdated",

			"TestsResult",

			"TestsRunEnded",

			"TestsRunStarted",

			"TestsRunUpdated",

			"TestsTaskFinished",

			"TestsTaskStarted",
		]) {
			expect(Tests, Channel).toContain(`SkyEvent.${Channel}`);
		}

		expect(Tests).not.toContain('Register("sky://tests/');
	});

	it("progress cancellation forwards progress.cancel from native and DOM paths", () => {
		const Progress = Read(
			"Element/Sky/Source/Function/Sky/Bridge/Progress.ts",
		);

		expect(Progress).toContain('"progress.cancel"');

		expect(Progress).toContain("NotifyProgressCancel(ID)");

		expect(Progress).toContain("Cancellable === true");
	});

	it("BrowserProxy installs the Mountain proxy and loads the workbench", () => {
		expect(ProxySource).toContain("__MOUNTAIN_PROXY__");

		expect(ProxySource).toContain(
			"TelemetryEvents.MarkBrowserProxyProxyInstalled",
		);

		expect(ProxySource).toContain(
			"Generated/TelemetrySchema/Constants.js",
		);

		expect(ProxySource).toContain("MountainIPCInvoke");

		expect(ProxySource).toContain('"cocoon:request"');

		expect(ProxySource).toContain('"cocoon:notify"');

		expect(ProxySource).toContain("available:");

		expect(ProxySource).toContain("services:");

		expect(ProxySource).toContain("HostInvoke");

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

	it("installer depth covers multi-glob search and OutputHide", () => {
		for (const Token of [
			"search:findFiles",

			"IncludePatterns",

			"Globs.map",
		]) {
			expect(Search, Token).toContain(Token);
		}

		for (const Token of [
			"OutputHide",

			"workbench.panel.output",

			"closeView",
		]) {
			expect(EditorAndOutput, Token).toContain(Token);
		}
	});

	it("dead-channel listeners defer service-dependent calls on cel:services-ready", () => {
		const DeadChannel = Read(
			"Element/Sky/Source/Function/Sky/Bridge/InstallDeadChannelListeners.ts",
		);

		for (const Token of [
			"WhenService",

			"cel:services-ready",

			"WhenReady",

			"workspace-trust",
		]) {
			expect(DeadChannel, Token).toContain(Token);
		}
	});

	it("installer depth covers insets, data channels and AI settings search", () => {
		for (const Channel of [
			"sky://editor/inset-created",

			"sky://editor/inset-disposed",

			"sky://editor/inset-message",

			"sky://editor/inset-set-html",

			"sky://editor/inset-set-options",
		]) {
			expect(EditorOperations, Channel).toContain(`"${Channel}"`);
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

		for (const Channel of [
			"sky://aiSettingsSearch/providerRegistered",

			"sky://aiSettingsSearch/providerUnregistered",

			"sky://aiSettingsSearch/result",

			"sky://aiSettingsSearch/started",
		]) {
			expect(Search, Channel).toContain(`"${Channel}"`);
		}

		for (const Token of [
			"registerSettingsSearchProvider",

			"startAISettingsSearch",

			"handleSearchResult",

			"cel:ai-settings:started",
		]) {
			expect(Search, Token).toContain(Token);
		}
	});

	it("comments viewlet is exposed, seeded and forwards the active thread", () => {
		for (const Token of [
			"Comment: Resolve(InstantiationService, ICommentService)",

			"CommentService: Resolve(InstantiationService, ICommentService)",
		]) {
			expect(ExposeAccessor, Token).toContain(Token);
		}

		for (const Token of [
			"CommentServiceOf",

			"registerCommentController",

			"updateComments",

			"__CEL_COMMENTS_SEED__",

			"cel:comments:seed",

			"setCurrentCommentThread",

			"setActiveCommentAndThread",

			"cel:comments:active-thread",

			"cel:services-ready",
		]) {
			expect(Comments, Token).toContain(Token);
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

	it("AI settings search forwards cancellation", () => {
		for (const Token of [
			"isCancellationRequested",

			"onCancellationRequested",

			"cancel: true",

			"searchID: SearchID",

			"startAISettingsSearch",

			"DispatchCancel",
		]) {
			expect(Search, Token).toContain(Token);
		}
	});

	it("quick-input hide channels keep live sessions and drop dead aliases", () => {
		for (const Token of [
			"sky://quickpick/hide",

			"sky://input-box/hide",

			"HandleHide",

			"CloseLiveSession",

			"HideSessionIDFrom",

			"LiveSessions.delete",

			"Target?.hide?.",

			"Target?.dispose?.",
		]) {
			expect(UIRequests, Token).toContain(Token);
		}

		for (const Dead of [
			'Register("sky://ui/',

			'Register("sky://quickpick/createOrUpdate"',

			'Register("sky://input-box/createOrUpdate"',
		]) {
			expect(UIRequests, Dead).not.toContain(Dead);
		}
	});

	it("message actions return the numeric handle in offered order", () => {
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

		expect(UIRequests, "Raw?.RequestIdentifier").toContain(
			"Raw?.RequestIdentifier",
		);

		for (const Marker of [
			"Options?.Actions ??",

			"(Array.isArray(Options) ? Options : undefined)",

			"isCloseAffordance",

			"void ResolveUIRequest(Raw.RequestIdentifier, null);",

			"NotificationSvc.notify",

			"const ResolveOnce = (Title: string | null) => {",

			"FallbackTimer",
		]) {
			expect(NotificationSource, Marker).toContain(Marker);
		}
	});

	it("dialog options map end-to-end with URIComponents replies", () => {
		for (const Marker of [
			"const DialogFilters = (",

			"Options?.filterList ??",

			"const DialogFields = (Options: any) => {",

			'HasProperty("multiSelections")',

			'Request["filters"] = Fields.Filters;',

			'"dialog:showOpenDialog",',

			'"dialog:showSaveDialog",',

			"const DialogOpenHandler: Handler = (Payload: any): void => {",

			"const DialogSaveHandler: Handler = (Payload: any): void => {",

			// The workbench file dialogs are the canonical owner for
			// open/save; the prompt owner lives in Notification.ts.
			'typeof FileDialog.showOpenDialog !== "function"',

			'typeof FileDialog.showSaveDialog !== "function"',

			"FileDialog.showOpenDialog(Request)",

			"FileDialog.showSaveDialog(Request)",

			"ResolveDialogRequest(RequestID, Workbench);",
		]) {
			expect(SimpleRelays, Marker).toContain(Marker);
		}

		for (const Marker of [
			'typeof DialogSvc.prompt !== "function"',

			"Promise.resolve(DialogSvc.prompt(Prompt))",
		]) {
			expect(NotificationSource, Marker).toContain(Marker);
		}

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

			"pub(crate) fn Fn(Options:&Value) -> Option<Vec<FileFilter::Struct>> {",

			'.get("properties")',

			"OpenDialog::Struct",

			"crate::VSCode::base::common::uri::URI::file::Fn(",
		]) {
			expect(ShowOpenDialog, Marker).toContain(Marker);
		}

		for (const Marker of [
			"SaveDialog::Struct",

			"crate::VSCode::base::common::uri::URI::file::Fn(",

			"URIComponents",
		]) {
			expect(ShowSaveDialog, Marker).toContain(Marker);
		}
	});

	it("test provider sidecar runs are handled", () => {
		for (const Marker of [
			"const RangeCtor = (globalThis as any).__CEL_SERVICES__?.Range;",

			"const HandleTestProviderRunStarted: Handler = (Payload: any): void => {",

			"const HandleTestProviderRunStatusChanged: Handler = (Payload: any): void => {",

			"SkyEvent.TestRunStarted",

			"SkyEvent.TestRunStatusChanged",

			"ExtHostTesting$provideTestFollowups",
		]) {
			expect(Tests, Marker).toContain(Marker);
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
