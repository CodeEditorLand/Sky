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
 * - Wave-9 installer depth: `InstallSearch` fans out one `search:findFiles`
 *   call per include glob per folder, `InstallTasksAndDecorations` reports
 *   task completion through `customExecutionComplete` on
 *   `ITaskService.onDidStateChange`, and `InstallEditorAndOutput.OutputHide`
 *   closes the Output view via `IViewsService.closeView("workbench.panel.output")`.
 * - Wave-11 installer depth: `InstallEditorOperations` mirrors the five
 *   `sky://editor/inset-*` channels into `cel:editor:inset-*` DOM events and
 *   relays inset messages/dispose plus data-channel and link-presentation
 *   rules to Cocoon; `InstallSearch` registers the bridge
 *   `IAiSettingsSearchService` provider, dispatches `startAiSettingsSearch`
 *   and forwards `sky://aiSettingsSearch/result` to `handleSearchResult`.
 * - Wave-12 depth: `InstallComments` registers one bridge comment controller
 *   per Mountain controller through the exposed `ICommentService`
 *   (`Comment`/`CommentService` in `CELExposeAccessor`), feeds snapshots
 *   through `updateComments`, seeds from `__CEL_COMMENTS_SEED__`/
 *   `cel:comments:seed` and forwards the active thread; `InstallEditorOperations`
 *   paints editor inset view zones through the exposed `IWebviewService`
 *   (`Webview`/`WebviewService`); `InstallSearch` forwards AI settings-search
 *   cancellation; `InstallUIRequests` handles `sky://quickpick/hide` and
 *   `sky://input-box/hide` (`hide()` keeps the session, `dispose()` removes it)
 *   with the dead forward-compat alias listeners removed.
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

const UIRequests = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallUIRequests.ts",
);

const TasksAndDecorations = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations.ts",
);

const Tests = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallTests.ts",
);

const Search = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallSearch.ts",
);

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

		for (const Hide of [
			"sky://quickpick/hide",
			"sky://input-box/hide",
		]) {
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
		]) {
			expect(Tests, Token).toContain(Token);
		}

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

	it("BrowserProxy installs the Mountain proxy and loads the workbench", () => {
		expect(ProxySource).toContain("__MOUNTAIN_PROXY__");

		expect(ProxySource).toContain("land:browserproxy:proxy:installed");

		expect(ProxySource).toContain("MountainIPCInvoke");

		expect(ProxySource).toContain('"cocoon:request"');

		expect(ProxySource).toContain('"cocoon:notify"');

		expect(ProxySource).toContain("available:");

		expect(ProxySource).toContain("services:");

		expect(ProxySource).toContain("TauriInvoke");

		expect(WorkbenchSource).toContain(
			'const WorkbenchURL = "/vs/code/browser/workbench/workbench.js";',
		);

		expect(WorkbenchSource).toContain(
			"land:browserproxy:workbench:start",
		);

		expect(WorkbenchSource).toContain(
			"land:browserproxy:workbench:loaded",
		);

		expect(WorkbenchSource).toContain("land:browserproxy:proxy:probe");

		expect(WorkbenchSource).toContain(
			"land:browserproxy:workbench:error",
		);
	});

	it("wave-9 installer depth covers multi-glob search, task completion and OutputHide", () => {
		for (const Token of [
			"search:findFiles",

			"IncludePatterns",

			"Globs.map",
		]) {
			expect(Search, Token).toContain(Token);
		}

		for (const Token of ["customExecutionComplete", "onDidStateChange"]) {
			expect(TasksAndDecorations, Token).toContain(Token);
		}

		for (const Token of [
			"OutputHide",

			"workbench.panel.output",

			"closeView",
		]) {
			expect(EditorAndOutput, Token).toContain(Token);
		}
	});

	it("wave-11 installer depth covers insets, data channels and AI settings search", () => {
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
			"startAiSettingsSearch",
			"handleSearchResult",
			"cel:ai-settings:started",
		]) {
			expect(Search, Token).toContain(Token);
		}
	});

	it("wave-12 comments viewlet is exposed, seeded and forwards the active thread", () => {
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

	it("wave-12 insets paint through the exposed IWebviewService", () => {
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

	it("wave-12 AI settings search forwards cancellation", () => {
		for (const Token of [
			"isCancellationRequested",
			"onCancellationRequested",
			"cancel: true",
			"searchId: SearchID",
			"startAiSettingsSearch",
			"DispatchCancel",
		]) {
			expect(Search, Token).toContain(Token);
		}
	});

	it("wave-12 quick-input hide channels keep live sessions and drop dead aliases", () => {
		for (const Token of [
			"sky://quickpick/hide",
			"sky://input-box/hide",
			"HandleHide",
			"CloseLiveSession",
			"HideSessionIdFrom",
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
});
