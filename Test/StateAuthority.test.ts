/**
 * # Sky/Test/StateAuthority.test.ts: state-authority matrix freshness and dead-mirror gate.
 *
 * @module Test/StateAuthority
 *
 * ## Contract
 *
 * - `Matrix.json is current`: running `.config/land/state-authority/Generate.mjs
 *   --check` succeeds; the checked-in matrix matches the upstream service facts,
 *   Cocoon ownership sets, Sky bridge gates and DOM mirror table.
 * - `statusbar bridge owns messages only`: the accessor map, readiness gate and
 *   entry builders are absent; the four entry channels stay registered with
 *   `IgnoreOwnedEntry`; their `cel:statusbar:*` DOM mirrors are still derived.
 * - `diagnostics yields ext-host owners to stock MainThreadDiagnostics`: the
 *   native-RPC gate and `$`-prefixed Mountain task-owner predicate exist, and
 *   Cocoon's `StockRendererDiagnosticsMethods` set carries `changeMany`/`clear`.
 * - `SCM provider and quick-diff registration stay diagnostic-only`: the SCM
 *   provider gate is the literal `true`, quick-diff follows native RPC, and
 *   decorations/terminal gates are present.
 * - `language providers are still pending`: Cocoon's 36-method
 *   `StockRendererLanguageMethods` set is recorded while Sky's wildcard
 *   providers have no native gate yet, so the matrix reports them as pending.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Static source inspection and matrix comparison only; the workbench,
 *   Mountain and Cocoon are not executed.
 */

import { spawnSync } from "node:child_process";

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const Here = path.dirname(fileURLToPath(import.meta.url));

const SkyRoot = path.resolve(Here, "..");

const LandRoot = path.resolve(SkyRoot, "../..");

const BridgeRoot = path.join(
	SkyRoot,
	"Source",
	"Function",
	"Sky",
	"Bridge",
);

const ReadBridge = (Name: string): string =>
	fs.readFileSync(path.join(BridgeRoot, Name), "utf8");

const MatrixPath = path.join(
	LandRoot,
	".config",
	"land",
	"generated",
	"state-authority",
	"Matrix.json",
);

const Matrix = JSON.parse(fs.readFileSync(MatrixPath, "utf8"));

const Domain = (Name: string): any => {
	const Found = Matrix.Domains.find((Entry: any) => Entry.Domain === Name);

	expect(Found, Name).toBeDefined();

	return Found;
};

describe("state authority matrix", () => {
	it("Matrix.json is current with the derived source facts", () => {
		const Result = spawnSync(
			process.execPath,

			[
				path.join(
					LandRoot,
					".config",
					"land",
					"state-authority",
					"Generate.mjs",
				),

				"--check",
			],

			{ encoding: "utf8" },
		);

		expect(Result.status, `${Result.stdout}\n${Result.stderr}`).toBe(0);

		expect(Result.stdout).toContain("Matrix.json is current");
	});

	it("statusbar bridge owns messages only", () => {
		const Source = ReadBridge("InstallStatusbar.ts");

		for (const Removed of [
			"StatusbarAccessors",

			"StatusbarGate",

			"ApplyEntry",

			"BuildEntry",

			"NormalizeColor",

			"AlignmentToNumber",
		]) {
			expect(Source, Removed).not.toContain(Removed);
		}

		expect(Source).toContain("const IgnoreOwnedEntry");

		for (const [Channel, EventName, Handler] of [
			["sky://statusbar/update", "StatusBarUpdate", "IgnoreOwnedEntry"],

			["sky://statusbar/set-entry", "StatusBarSetEntry", "IgnoreOwnedEntry"],

			["sky://statusbar/dispose", "StatusBarDispose", "IgnoreOwnedEntry"],

			[
				"sky://statusbar/dispose-entry",
				"StatusBarDisposeEntry",
				"IgnoreOwnedEntry",
			],

			["sky://statusbar/set-message", "StatusBarSetMessage", "SetMessage"],

			[
				"sky://statusbar/dispose-message",
				"StatusBarDisposeMessage",
				"DisposeMessage",
			],
		]) {
			expect(Source, Channel).toMatch(
				new RegExp(
					`Register\\(\\s*(?:"${Channel}"|SkyEvent\\.${EventName})\\s*,\\s*${Handler}\\s*\\)`,
				),
			);
		}

		const Statusbar = Domain("statusbar.entries");

		expect(Statusbar.Authority).toContain("MainThreadStatusBar");

		expect(Statusbar.Services[0].Upstream.Symbol).toBe(
			"IStatusbarService",
		);

		expect(
			Statusbar.RemovedSymbols.every((Entry: any) => Entry.Absent),
		).toBe(true);

		expect(Statusbar.Projections[0].Gate.Present).toBe(true);

		for (const DomEvent of [
			"cel:statusbar:set-entry",

			"cel:statusbar:dispose",

			"cel:statusbar:dispose-entry",
		]) {
			expect(
				Statusbar.DomMirrors.map((Entry: any) => Entry.DomEvent),
				DomEvent,
			).toContain(DomEvent);
		}
	});

	it("diagnostics yields ext-host owners to stock MainThreadDiagnostics", () => {
		const Source = ReadBridge("InstallDiagnostics.ts");

		expect(Source).toContain(
			"const NativeExtensionHostOwnsDiagnostics = IsNativeExtensionHostRPC();",
		);

		expect(Source).toContain("const IsMountainTaskOwner");

		expect(Source).toContain('Owner.startsWith("$")');

		expect(Source).toContain(
			"if (NativeExtensionHostOwnsDiagnostics && !IsMountainTaskOwner(Owner))",
		);

		const Diagnostics = Domain("diagnostics.markers");

		expect(Diagnostics.Projections[0].Gate.Expression).toBe(
			"IsNativeExtensionHostRPC()",
		);

		expect(Diagnostics.CocoonOwnership.Set).toBe(
			"StockRendererDiagnosticsMethods",
		);

		expect(Diagnostics.CocoonOwnership.MethodNames).toEqual([
			"changeMany",

			"clear",
		]);

		expect(Diagnostics.DomMirrors).toContainEqual({
			Channel: "SkyEvent.DiagnosticsChanged",

			DomEvent: "cel:diagnostics:changed",
		});
	});

	it("SCM provider and quick-diff registration stay diagnostic-only", () => {
		const Source = ReadBridge("InstallSCM.ts");

		expect(Source).toContain(
			"const NativeSCMProviderOwnsRepository = true;",
		);

		expect(Source).toContain("if (NativeSCMProviderOwnsRepository) return;");

		expect(Source).toContain(
			"const NativeExtensionHostOwnsQuickDiff = IsNativeExtensionHostRPC();",
		);

		expect(Domain("scm.repositories").Projections[0].Gate).toMatchObject({
			Symbol: "NativeSCMProviderOwnsRepository",

			Expression: "true",

			Present: true,
		});

		expect(Domain("scm.quickDiff").Projections[0].Gate).toMatchObject({
			Symbol: "NativeExtensionHostOwnsQuickDiff",

			Expression: "IsNativeExtensionHostRPC()",

			Present: true,
		});

		expect(Domain("scm.repositories").Services[0].Upstream.Symbol).toBe(
			"ISCMService",
		);

		expect(Domain("scm.quickDiff").Services[0].Upstream.Symbol).toBe(
			"IQuickDiffService",
		);
	});

	it("decorations and terminal mirrors are gated to stock ownership", () => {
		expect(ReadBridge("InstallTasksAndDecorations.ts")).toContain(
			"const NativeExtensionHostOwnsDecorations = IsNativeExtensionHostRPC();",
		);

		expect(ReadBridge("InstallProgressTerminalWorkSpace.ts")).toContain(
			"const NativeTerminalStockOwnsExtHost = true;",
		);

		expect(Domain("decorations.providers").Projections[0].Gate).toMatchObject(
			{
				Expression: "IsNativeExtensionHostRPC()",

				Present: true,
			},
		);

		expect(Domain("decorations.providers").CocoonOwnership.MethodNames).toEqual(
			["registerDecorationProvider", "unregisterDecorationProvider", "onDidChange"],
		);

		expect(Domain("terminal.state").Projections[0].Gate).toMatchObject({
			Expression: "true",

			Present: true,
		});
	});

	it("reports wildcard language providers as pending against Cocoon ownership", () => {
		const Language = Domain("language.providers");

		expect(Language.Authority).toContain("MainThreadLanguageFeatures");

		expect(Language.CocoonOwnership.Set).toBe("StockRendererLanguageMethods");

		expect(Language.CocoonOwnership.Methods).toBe(36);

		for (const Method of [
			"registerHoverProvider",

			"registerCompletionsProvider",

			"registerInlineCompletionsSupport",

			"unregister",
		]) {
			expect(Language.CocoonOwnership.MethodNames, Method).toContain(Method);
		}

		expect(Language.Projections.every((Entry: any) => !Entry.Gate.Present)).toBe(
			true,
		);

		expect(
			Language.Mirrors.every((Entry: any) =>
				Entry.Status.startsWith("pending"),
			),
		).toBe(true);

		expect(Language.InstallSites.every((Entry: any) => !Entry.NativeGatePresent)).toBe(
			true,
		);
	});

	it("every domain carries an authority, an upstream service fact and a mirror verdict", () => {
		expect(Matrix.Schema).toBe("Land.StateAuthority/1");

		for (const Entry of Matrix.Domains) {
			expect(Entry.Authority, Entry.Domain).toBeTruthy();

			expect(Entry.Services.length, Entry.Domain).toBeGreaterThan(0);

			for (const Service of Entry.Services) {
				expect(Service.Present, `${Entry.Domain}:${Service.BagKey}`).toBe(true);

				expect(
					Service.Upstream?.Symbol,
					`${Entry.Domain}:${Service.BagKey}`,
				).toBeTruthy();

				expect(Service.Upstream?.SourceSHA256).toMatch(/^[0-9a-f]{64}$/);
			}

			expect(Entry.Mirrors.length, Entry.Domain).toBeGreaterThan(0);
		}
	});
});
