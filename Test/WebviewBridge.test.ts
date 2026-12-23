/**
 * # Sky/Test/WebviewBridge.test.ts: static wiring gate for the webview bridge paths.
 *
 * @module Test/WebviewBridge
 *
 * ## Contract
 *
 * - `webview binary buffers round-trip as base64`: `InstallWebView` decodes and
 *   encodes base64 `buffers`, revives `$$vscode_array_buffer_reference$$`
 *   placeholders, and is the sole owner of the `cel:webview:message` relay.
 * - `custom editors dispatch the webview.customEditor effect family`: Sky calls
 *   `webview.customEditor.*` through `DispatchFrontendCommand` and keeps a
 *   lightweight `ICustomEditorModel` (no backups, `canHotExit` false), while
 *   Mountain's `Webview` effect routes the same family and
 *   `CustomEditorProvider` emits `sky://editor/apply-text-edits` metadata.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Static source inspection only; it does not load the bridge or the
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

const Webview = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallWebView.ts",
);

const WebviewEffect = Read(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/Webview.rs",
);

const CustomEditorProvider = Read(
	"Element/Mountain/Configuration/Source/Environment/CustomEditorProvider.rs",
);

describe("Sky webview bridge wiring", () => {
	it("webview binary buffers round-trip as base64 and the installer owns the message relay", () => {
		for (const Token of [
			"$$vscode_array_buffer_reference$$",

			"buffers",

			"base64",

			"cel:webview:message",

			"cel:webview:post-message",

			"sole owner",
		]) {
			expect(Webview, Token).toContain(Token);
		}
	});

	it("custom editors dispatch the webview.customEditor effect family and keep a Sky model", () => {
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
