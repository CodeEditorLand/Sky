/**
 * # Sky/Test/Wave4Bridge.test.ts: static wiring gate for the wave-4 bridge paths.
 *
 * @module Test/Wave4Bridge
 *
 * ## Contract
 *
 * - `extension PTYs use the custom PTY path`: `InstallProgressTerminalWorkSpace`
 *   creates extension PTY instances with `isExtensionCustomPtyTerminal` and a
 *   `customPtyImplementation`, routes input/shutdown/cwd through
 *   `$acceptProcessInput`, `$acceptProcessShutdown` and
 *   `$acceptProcessRequestCwd`, buffers output until `xterm.raw` exists, and
 *   resolves cwd from the `sky://terminal/property-changed` event.
 * - `webview binary buffers round-trip as base64`: `InstallWebView` decodes and
 *   encodes base64 `buffers`, revives `$$vscode_array_buffer_reference$$`
 *   placeholders, and is the sole owner of the `cel:webview:message` relay.
 * - `custom editors dispatch the webview.customEditor effect family`: Sky calls
 *   `webview.customEditor.*` through `DispatchFrontendCommand` and keeps a
 *   lightweight `ICustomEditorModel` (no backups, `canHotExit` false), while
 *   Mountain's `Webview` effect routes the same family and
 *   `CustomEditorProvider` emits `sky://editor/apply-text-edits` metadata.
 * - `SCM registers primary, secondary and contributed quick-diff providers`:
 *   `InstallSCM` calls `IQuickDiffService.addQuickDiffProvider` for all three
 *   kinds, keeps provider observables as real workbench `observableValue`s
 *   when exposed (live-derived `StaticObservable`s otherwise), and reports
 *   input-box value/selection and enablement/visibility updates.
 * - Wave-12 shell integration: `InstallProgressTerminalWorkSpace` stores the
 *   per-terminal `shellIntegrationNonce` and reports `isTrusted: true` only
 *   when the OSC 633 sequence's nonce matches (`IsTrustedNonce`), retries
 *   idempotent terminal-state invokes, registers contributed profile entries
 *   and tracks the `ProviderRegistered -> Requested -> Reply -> Activated`
 *   phases; `TerminalProvider` injects the bash/zsh/fish/pwsh scripts with
 *   `VSCODE_NONCE`, forgets phases on unregister and `OrphanProvider`
 *   `Clear_On_Reconnect` clears every phase row on reconnect.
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

const Terminal = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace.ts",
);

const TerminalProvider = Read(
	"Element/Mountain/Configuration/Source/Environment/TerminalProvider.rs",
);

const TerminalScripts = Read(
	"Element/Mountain/Configuration/Source/Environment/Terminal.rs",
);

const OrphanProvider = Read(
	"Element/Mountain/Configuration/Source/Environment/OrphanProvider.rs",
);

const Webview = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallWebView.ts",
);

const SCM = Read("Element/Sky/Source/Function/Sky/Bridge/InstallSCM.ts");

const WebviewEffect = Read(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/Webview.rs",
);

const CustomEditorProvider = Read(
	"Element/Mountain/Configuration/Source/Environment/CustomEditorProvider.rs",
);

describe("Sky wave-4 bridge wiring", () => {
	it("extension PTYs use the custom PTY path and property-changed events", () => {
		for (const Token of [
			"isExtensionCustomPtyTerminal",

			"customPtyImplementation",

			"$acceptProcessInput",

			"$acceptProcessShutdown",

			"$acceptProcessRequestCwd",

			"TerminalPropertyChanged",

			"sky://terminal/property-changed",

			"xterm.raw",
		]) {
			expect(Terminal, Token).toContain(Token);
		}
	});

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

	it("SCM registers primary, secondary and contributed quick-diff providers", () => {
		for (const Token of [
			"addQuickDiffProvider",

			"QuickDiffService",

			"hasQuickDiffProvider",

			"hasSecondaryQuickDiffProvider",

			'kind: "primary"',

			'kind: "secondary"',

			'kind: "contributed"',

			"StaticObservable",

			"observableValue",

			"onInputBoxValueChange",

			"setSelectedSourceControl",

			"setInputBoxEnablement",

			"setInputBoxVisibility",
		]) {
			expect(SCM, Token).toContain(Token);
		}
	});

	it("wave-12 shell integration verifies the nonce and cleans provider phases", () => {
		for (const Token of [
			"ShellIntegrationNonces",
			"shellIntegrationNonce",
			"NonceOf",
			"IsTrustedNonce",
			"isTrusted: IsTrustedNonce",
			"InvokeMountainWithRetry",
			"registerInternalContributedProfile",
			"ProviderRegistered",
			"Requested",
			"Reply",
			"Activated",
			"ForgetTerminalState",
		]) {
			expect(Terminal, Token).toContain(Token);
		}

		expect(Terminal).not.toContain(
			"always reported with `isTrusted: false`",
		);

		for (const Token of [
			"VSCODE_NONCE",
			"shellIntegrationNonce",
			"MarkTerminalProviderPhase",
			"ForgetTerminalProviderPhase",
			"ClearTerminalProviderPhases",
			"TerminalProviderPhasesSnapshot",
		]) {
			expect(TerminalProvider, Token).toContain(Token);
		}

		for (const Script of [
			"bash.rc",
			"zsh.zsh",
			"fish.fish",
			"powershell.ps1",
		]) {
			expect(TerminalScripts, Script).toContain(Script);
		}

		expect(OrphanProvider).toContain("Clear_On_Reconnect");

		expect(OrphanProvider).toContain("ClearTerminalProviderPhases");
	});
});
