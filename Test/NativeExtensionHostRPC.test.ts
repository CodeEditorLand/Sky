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
 * - Only `InstallCommands` still consults the accessor (in native-RPC mode it
 *   leaves fire-and-forget `sky://command/execute` payloads to Rest's
 *   IPCRenderer listener and owns only round-trip payloads carrying a
 *   `RequestIdentifier`, so each request executes exactly once and awaited
 *   commands return the real serialized result); the applyEdit, editor-edit,
 *   task-bootstrap, language-feature and inline-completion installers run in
 *   every mode and never read the runtime global directly.
 *   `InstallEditorOperations` keeps the stock-renderer duplicate-forward skips
 *   (`AttachModelContent`, `AttachSaveEvents`, and the legacy
 *   `AttachCodeEditorEvents`/`AttachVisibleEditorsEvents`/`AttachTabEvents`
 *   editor-state forwarders) behind the accessor, while the
 *   `EditorApplyTextEdits` handler still runs in every mode.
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

	it("is the only reader of the runtime flag; InstallCommands uses the accessor", () => {
		const Installers = ["InstallCommands.ts"];

		for (const Relative of Installers) {
			const Source = Read(Relative);

			expect(Source).toContain("IsNativeExtensionHostRPC()");

			expect(Source).not.toContain(
				"(globalThis as any).__LAND_EXTHOST_NATIVE_RPC__",
			);
		}

		const Helper = Read("NativeExtensionHostRPC.ts");

		expect(Helper).toContain(
			'typeof __LAND_EXTHOST_NATIVE_RPC__ !== "undefined"',
		);
	});

	it("splits sky://command/execute ownership so round-trip replies are answered once", () => {
		const Commands = Read("InstallCommands.ts");

		expect(Commands).not.toContain("if (!NativeRPC) {");

		expect(Commands).toContain(
			"!NativeRPC || ReadRequestIdentifier(RawPayload) !== undefined",
		);

		expect(Commands).toContain("SerializeCommandResult(ID, Result)");

		const RestRenderer = fs.readFileSync(
			path.join(
				SkyRoot,

				"..",

				"Rest",

				"Configuration",

				"Source",

				"Rewrite",

				"Polyfill",

				"IPCRenderer.ts",
			),

			"utf8",
		);

		// Rest's listener must leave reply-bearing payloads to Sky and must
		// never resolve Mountain's pending request with a hard-coded null.
		expect(RestRenderer).not.toContain("Result: null");

		expect(RestRenderer).toContain("if (RequestIdentifier) return;");
	});

	it("no longer skips applyEdit, editor edits, task bootstrap, language features or inline completions", () => {
		for (const Relative of [
			"InstallEditorAndOutput.ts",

			"InstallTaskService.ts",
		]) {
			const Source = Read(Relative);

			expect(Source, Relative).not.toContain("IsNativeExtensionHostRPC");

			expect(Source, Relative).not.toContain(
				"__LAND_EXTHOST_NATIVE_RPC__",
			);
		}

		const Bridge = Read("Function/InstallSkyBridge.ts");

		expect(Bridge).not.toContain("IsNativeExtensionHostRPC");

		expect(Bridge).not.toContain("if (!IsNativeExtensionHostRPC())");

		expect(Bridge).toContain(
			'await import("../InstallInlineCompletions.js")',
		);

		expect(Bridge).toContain(
			'await import("../InstallLanguageFeatures.js")',
		);

		const Operations = Read("InstallEditorOperations.ts");

		// The editor.edit / $tryApplyEdits handler must not return early.
		expect(Operations).not.toContain("if (NativeRPC) return;");

		// The stock-renderer duplicate-forward skips stay in place.
		expect(Operations).toContain(
			"if (!CodeEditorService || NativeRPC) return;",
		);

		expect(Operations).toContain("if (SaveAttached || NativeRPC) return;");

		// The legacy editor-state forwarders are also skipped: the stock
		// renderer MainThread* notifications over the native MessagePort are
		// the single writer of ext-host documents/editors/tabs.
		expect(Operations).toContain(
			"if (CodeEditorEventsAttached || NativeRPC) return;",
		);

		expect(Operations).toContain(
			"if (VisibleEditorsAttached || NativeRPC) return;",
		);

		expect(Operations).toContain("if (TabsAttached || NativeRPC) return;");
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
