/**
 * # Sky/Test/NativeExtensionHostRPC.test.ts: native extension-host RPC accessor and build-define contract.
 *
 * @module Test/NativeExtensionHostRPC
 *
 * ## Contract
 *
 * - `IsNativeExtensionHostRPC` reads the runtime `__LAND_EXTHOST_NATIVE_RPC__`
 *   global only when the build-time define is absent, and treats only the
 *   boolean `true` as active.
 * - The generated `SkyBridgeAdapters.ts` policy guards consume the accessor:
 *   each family adapter exposes `NativeExtensionHostOwns()` (ownership rows AND
 *   native-RPC mode) and `StockOwnsExtHost` (ownership rows only). Migrated
 *   installers no longer import `IsNativeExtensionHostRPC` directly.
 *   `InstallCommands` keeps the round-trip-only `sky://command/execute`
 *   ownership behind `SkyCommandsAdapter.NativeExtensionHostOwns()`, so each
 *   request executes exactly once and awaited commands return the real
 *   serialized result. `InstallEditorOperations` keeps the stock-renderer
 *   duplicate-forward skips (`AttachModelContent`, `AttachSaveEvents`, and the
 *   legacy `AttachCodeEditorEvents`/`AttachVisibleEditorsEvents`/`AttachTabEvents`
 *   editor-state forwarders) behind
 *   `SkyEditorOperationsAdapter.NativeExtensionHostOwns()`.
 * - `astro.config.ts` bakes `__LAND_EXTHOST_NATIVE_RPC__` as `false` only when
 *   no emitted page can load Wind's preload (the pages that do are
 *   Electron, Mountain, BrowserProxy, Bundled/Electron and an electron manifest).
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Static source inspection plus the runtime fallback path; no bundler build is
 *   run here, so the define-folded branch is verified by the config contract.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vitest";

import { IsNativeExtensionHostRPC } from "../Source/Function/Sky/Bridge/NativeExtensionHostRPC.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const SkyRoot = path.resolve(Here, "..");

const BridgeRoot = path.join(
	SkyRoot,

	"Source",

	"Function",

	"Sky",

	"Bridge",
);

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(BridgeRoot, Relative), "utf8");

/** Concatenated source of the decomposed `InstallSkyBridge` leaves. */
const ReadSkyBridge = (Directory: string): string =>
	fs
		.readdirSync(Directory, { withFileTypes: true })
		.map((Entry) =>
			Entry.isDirectory()
				? ReadSkyBridge(path.join(Directory, Entry.name))
				: fs.readFileSync(path.join(Directory, Entry.name), "utf8"),
		)
		.join("\n");

const Global = globalThis as unknown as {
	__LAND_EXTHOST_NATIVE_RPC__?: unknown;
};

const Original = Global.__LAND_EXTHOST_NATIVE_RPC__;

afterEach(() => {
	if (Original === undefined) delete Global.__LAND_EXTHOST_NATIVE_RPC__;
	else Global.__LAND_EXTHOST_NATIVE_RPC__ = Original;
});

describe("native extension-host RPC accessor", () => {
	it("reads the runtime global when the build define is absent", () => {
		delete Global.__LAND_EXTHOST_NATIVE_RPC__;

		expect(IsNativeExtensionHostRPC()).toBe(false);

		Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

		expect(IsNativeExtensionHostRPC()).toBe(true);

		Global.__LAND_EXTHOST_NATIVE_RPC__ = "true";

		expect(IsNativeExtensionHostRPC()).toBe(false);

		Global.__LAND_EXTHOST_NATIVE_RPC__ = 1;

		expect(IsNativeExtensionHostRPC()).toBe(false);
	});

	it("is the only reader of the runtime flag; generated adapters consume the accessor", () => {
		const GeneratedDirectory = path.join(
			SkyRoot,

			"Source",

			"Generated",

			"Bridge",

			"SkyBridgeAdapters",
		);

		const FamilyModules = fs
			.readdirSync(GeneratedDirectory)
			.filter((Entry) => Entry.endsWith(".ts"))
			.sort();

		expect(FamilyModules.length).toBeGreaterThanOrEqual(14);

		for (const Family of FamilyModules) {
			const Source = fs.readFileSync(
				path.join(GeneratedDirectory, Family),

				"utf8",
			);

			if (Family === "Shared.ts" || Family === "MethodRows.ts") continue;

			expect(Source, Family).toContain(
				'import { IsNativeExtensionHostRPC } from "../../../Function/Sky/Bridge/NativeExtensionHostRPC.js";',
			);
		}

		expect(
			fs.readFileSync(
				path.join(
					SkyRoot,

					"Source",

					"Generated",

					"Bridge",

					"SkyBridgeAdapters.ts",
				),

				"utf8",
			),
		).not.toContain("IsNativeExtensionHostRPC");

		for (const Relative of [
			"InstallCommands.ts",

			"InstallSimpleRelays.ts",

			"InstallDiagnostics.ts",

			"InstallDebug.ts",

			"InstallTaskService.ts",
		]) {
			const Source = Read(Relative);

			expect(Source, Relative).not.toContain("IsNativeExtensionHostRPC");

			expect(Source, Relative).not.toContain(
				"(globalThis as any).__LAND_EXTHOST_NATIVE_RPC__",
			);
		}

		const EditorAndOutput = ReadSkyBridge(
			path.join(BridgeRoot, "InstallEditorAndOutput"),
		);

		expect(EditorAndOutput).not.toContain("IsNativeExtensionHostRPC");

		expect(EditorAndOutput).not.toContain(
			"(globalThis as any).__LAND_EXTHOST_NATIVE_RPC__",
		);

		const EditorOperations = ReadSkyBridge(
			path.join(BridgeRoot, "InstallEditorOperations"),
		);

		expect(EditorOperations).not.toContain("IsNativeExtensionHostRPC");

		expect(EditorOperations).not.toContain(
			"(globalThis as any).__LAND_EXTHOST_NATIVE_RPC__",
		);

		const ProgressTerminalWorkSpace = ReadSkyBridge(
			path.join(BridgeRoot, "InstallProgressTerminalWorkSpace"),
		);

		expect(ProgressTerminalWorkSpace).not.toContain(
			"IsNativeExtensionHostRPC",
		);

		expect(ProgressTerminalWorkSpace).not.toContain(
			"(globalThis as any).__LAND_EXTHOST_NATIVE_RPC__",
		);

		const WebView = ReadSkyBridge(path.join(BridgeRoot, "InstallWebView"));

		expect(WebView).not.toContain("IsNativeExtensionHostRPC");

		expect(WebView).not.toContain(
			"(globalThis as any).__LAND_EXTHOST_NATIVE_RPC__",
		);

		const TestingBridge = ReadSkyBridge(
			path.join(BridgeRoot, "InstallTests"),
		);

		expect(TestingBridge).not.toContain("IsNativeExtensionHostRPC");

		expect(TestingBridge).not.toContain(
			"(globalThis as any).__LAND_EXTHOST_NATIVE_RPC__",
		);

		const TasksAndDecorations = ReadSkyBridge(
			path.join(BridgeRoot, "InstallTasksAndDecorations"),
		);

		expect(TasksAndDecorations).not.toContain("IsNativeExtensionHostRPC");

		expect(TasksAndDecorations).not.toContain(
			"(globalThis as any).__LAND_EXTHOST_NATIVE_RPC__",
		);

		expect(Read("NativeExtensionHostRPC.ts")).toContain(
			'typeof __LAND_EXTHOST_NATIVE_RPC__ !== "undefined"',
		);
	});

	it("splits sky://command/execute ownership so round-trip replies are answered once", () => {
		const Commands = Read("InstallCommands.ts");

		expect(Commands).not.toContain("if (!NativeRPC) {");

		expect(Commands).toContain(
			"!SkyCommandsAdapter.NativeExtensionHostOwns() ||",
		);

		expect(Commands).toContain(
			"ReadRequestIdentifier(RawPayload) !== undefined",
		);

		expect(Commands).toContain("SerializeCommandResult(ID, Result)");

		const RestPolyfill = path.join(
			SkyRoot,

			"..",

			"Rest",

			"Configuration",

			"Source",

			"Rewrite",

			"Polyfill",
		);

		const RestRenderer = [
			fs.readFileSync(path.join(RestPolyfill, "IPCRenderer.ts"), "utf8"),

			ReadSkyBridge(path.join(RestPolyfill, "IPCRenderer")),
		].join("\n");

		// Rest's listener must leave reply-bearing payloads to Sky and must
		// never resolve Mountain's pending request with a hard-coded null.
		expect(RestRenderer).not.toContain("Result: null");

		expect(RestRenderer).toContain("if (RequestIdentifier) return;");
	});

	it("does not skip applyEdit, editor edits or task bootstrap; language providers yield to stock under native RPC", () => {
		const EditorAndOutput = ReadSkyBridge(
			path.join(BridgeRoot, "InstallEditorAndOutput"),
		);

		expect(EditorAndOutput).not.toContain("IsNativeExtensionHostRPC");

		expect(EditorAndOutput).not.toContain("__LAND_EXTHOST_NATIVE_RPC__");

		for (const Relative of ["InstallTaskService.ts"]) {
			const Source = Read(Relative);

			expect(Source, Relative).not.toContain("IsNativeExtensionHostRPC");

			expect(Source, Relative).not.toContain(
				"__LAND_EXTHOST_NATIVE_RPC__",
			);
		}

		const Bridge = ReadSkyBridge(
			path.join(BridgeRoot, "Function", "InstallSkyBridge"),
		);

		expect(Bridge).not.toContain("IsNativeExtensionHostRPC");

		expect(Bridge).not.toContain("if (!IsNativeExtensionHostRPC())");

		expect(Bridge).toContain(
			'await import("../../../../InstallInlineCompletions.js")',
		);

		expect(Bridge).toContain(
			'await import("../../../../InstallLanguageFeatures.js")',
		);

		const LanguageFeatures = Read(
			"InstallLanguageFeatures/Function/InstallLanguageFeatures.ts",
		);

		expect(LanguageFeatures).toContain(
			"SkyLanguageFeaturesAdapter.NativeExtensionHostOwns();",
		);

		expect(LanguageFeatures).toContain(
			"if (NativeExtensionHostOwnsLanguageFeatures) return;",
		);

		const InlineCompletions = Read("InstallInlineCompletions.ts");

		expect(InlineCompletions).toContain(
			"SkyLanguageFeaturesAdapter.NativeExtensionHostOwns();",
		);

		expect(InlineCompletions).toContain(
			"if (!NativeExtensionHostOwnsInlineCompletions) {",
		);

		const Operations = ReadSkyBridge(
			path.join(BridgeRoot, "InstallEditorOperations"),
		);

		const CompactOperations = Operations.replace(/\s+/g, " ")
			.replace(/\( /g, "(")
			.replace(/ \)/g, ")");

		// The editor.edit / $tryApplyEdits handler must not return early.
		expect(Operations).not.toContain("if (NativeRPC) return;");

		expect(Operations).not.toContain("const NativeRPC =");

		expect(Operations).not.toContain("IsNativeExtensionHostRPC");

		// The stock-renderer duplicate-forward skips use the generated policy.
		expect(CompactOperations).toContain(
			"if (!CodeEditorService || SkyEditorOperationsAdapter.NativeExtensionHostOwns()) return;",
		);

		expect(CompactOperations).toContain(
			"if (Runtime.SaveAttached || SkyEditorOperationsAdapter.NativeExtensionHostOwns()) return;",
		);

		// The legacy editor-state forwarders are also skipped: the stock
		// renderer MainThread* notifications over the native MessagePort are
		// the single writer of ext-host documents/editors/tabs.
		expect(CompactOperations).toContain(
			"if (Runtime.CodeEditorEventsAttached || SkyEditorOperationsAdapter.NativeExtensionHostOwns()) return;",
		);

		expect(CompactOperations).toContain(
			"if (Runtime.VisibleEditorsAttached || SkyEditorOperationsAdapter.NativeExtensionHostOwns()) return;",
		);

		expect(CompactOperations).toContain(
			"if (Runtime.TabsAttached || SkyEditorOperationsAdapter.NativeExtensionHostOwns()) return;",
		);
	});

	it("yields testing callbacks, cancel, profile, task bootstrap and debug focus to stock under native RPC", () => {
		const Testing = ReadSkyBridge(path.join(BridgeRoot, "InstallTests"));

		expect(
			Testing.split("SkyTestingAdapter.NativeExtensionHostOwns()")
				.length - 1,
		).toBeGreaterThanOrEqual(7);

		for (const Marker of [
			"CocoonRequestStrict",

			"provideTestFollowups failed",

			"executeTestFollowup failed",

			"getTestsRelatedToCode failed",

			"cancelExtensionTestRun effect unavailable",

			"!SkyTestingAdapter.NativeExtensionHostOwns() &&",
		]) {
			expect(Testing, Marker).toContain(Marker);
		}

		const TaskService = Read("InstallTaskService.ts");

		expect(TaskService).toContain(
			"if (!SkyTaskAdapter.NativeExtensionHostOwns()) {",
		);

		expect(TaskService).not.toContain("_tasksReconnected = true");

		expect(TaskService).not.toContain("ForceTaskReconnected");

		expect(TaskService).not.toContain("__CEL_TASK_RECONNECT_SCHEDULED__");

		const Debug = Read("InstallDebug.ts");

		expect(
			Debug.split("SkyDebugAdapter.NativeExtensionHostOwns()").length - 1,
		).toBeGreaterThanOrEqual(4);

		expect(Debug).toContain(
			"if (SkyDebugAdapter.NativeExtensionHostOwns()) return;",
		);

		expect(Debug).toContain("const AlwaysRelays");

		expect(Debug).toContain("const NativeFallbackRelays");

		expect(Debug).toContain(
			"if (!SkyDebugAdapter.NativeExtensionHostOwns()) {",
		);
	});

	it("bakes the flag false only when no emitted page can load Wind's preload", () => {
		const Config = fs.readFileSync(
			path.join(SkyRoot, "astro.config.ts"),

			"utf8",
		);

		expect(Config).toContain(
			"__LAND_EXTHOST_NATIVE_RPC__: JSON.stringify(false)",
		);

		expect(Config).toContain('"Bundled/Electron"');

		expect(Config).toContain(
			'RestBundleState?.Manifest.variant === "electron"',
		);
	});
});
