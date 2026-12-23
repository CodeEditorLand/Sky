/**
 * # Sky/Test/TerminalBridge.test.ts: static wiring gate for the terminal bridge paths.
 *
 * @module Test/TerminalBridge
 *
 * ## Contract
 *
 * - `extension PTYs use the custom PTY path`: `InstallProgressTerminalWorkSpace`
 *   creates extension PTY instances with `isExtensionCustomPtyTerminal` and a
 *   `customPtyImplementation`, routes input/shutdown/cwd through
 *   `$acceptProcessInput`, `$acceptProcessShutdown` and
 *   `$acceptProcessRequestCwd`, buffers output until `xterm.raw` exists, and
 *   resolves cwd from the `sky://terminal/property-changed` event.
 * - Shell integration: `InstallProgressTerminalWorkSpace` stores the
 *   per-terminal `shellIntegrationNonce` and reports `isTrusted: true` only
 *   when the OSC 633 sequence's nonce matches (`IsTrustedNonce`), retries
 *   idempotent terminal-state invokes, registers contributed profile entries
 *   and tracks the `ProviderRegistered -> Requested -> Reply -> Activated`
 *   phases; `TerminalProvider` injects the bash/zsh/fish/pwsh scripts with
 *   `VSCODE_NONCE`, forgets phases on unregister and `OrphanProvider`
 *   `Clear_On_Reconnect` clears every phase row on reconnect.
 * - Terminal default profile: `ResolveDefaultProfile` resolves the shell,
 *   `SendDefaultProfileAtInit` sends `$acceptDefaultProfile` once the Cocoon
 *   connection is established, `land.default` is answered locally, and
 *   `DefaultProfilePhase` exposes `ShellResolved -> ProfileSelected ->
 *   ChangedNotified`.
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

describe("Sky terminal bridge wiring", () => {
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

	it("shell integration verifies the nonce and cleans provider phases", () => {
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

	it("terminal default profile is sent at init and land.default is local", () => {
		for (const Marker of [
			"pub(crate) async fn SendDefaultProfileAtInit(",

			"pub(crate) fn DefaultProfilePhase() -> Option<String> {",

			'MarkDefaultProfilePhase("ShellResolved");',

			'MarkDefaultProfilePhase("ProfileSelected");',

			'MarkDefaultProfilePhase("ChangedNotified");',

			'if ProviderID == "land.default" {',
		]) {
			expect(TerminalProvider, Marker).toContain(Marker);
		}

		expect(TerminalScripts).toContain("pub fn ResolveDefaultProfile(");
	});
});
