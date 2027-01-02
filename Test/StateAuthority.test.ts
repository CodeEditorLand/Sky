/**
 * # Sky/Test/StateAuthority.test.ts: state-authority matrix freshness and dead-mirror gate.
 *
 * @module Test/StateAuthority
 *
 * ## Contract
 *
 * - `typed projection is Rust-owned`: the generated
 *   `@codeeditorland/common/Generated/StateAuthority/StateAuthority.js`
 *   projection (owned under `Element/Common/TypeScript/Generated/StateAuthority/`)
 *   carries `Maintain.StateAuthority` provenance and digest; the retired `.mjs`
 *   generator pair and `Matrix.json` are absent.
 * - `statusbar bridge owns messages only`: the typed `statusbar.entries` domain
 *   records `MainThreadStatusBar` authority, the `IStatusbarService` upstream
 *   fact, the removed symbols, the present gate and the `cel:statusbar:*` DOM
 *   mirrors.
 * - `diagnostics yields ext-host owners to stock MainThreadDiagnostics`: the
 *   typed `diagnostics.markers` domain records the
 *   `SkyDiagnosticsAdapter.NativeExtensionHostOwns()` gate, Cocoon's
 *   `StockRendererDiagnosticsMethods` set carrying `changeMany`/`clear` and
 *   the `cel:diagnostics:changed` DOM mirror.
 * - `decorations and terminal gates are present`: the decoration/terminal
 *   generated adapter ownership gates remain recorded in the matrix.
 * - `language providers are gated against Cocoon ownership`: the generated
 *   ownership rows for `MainThreadLanguageFeaturesShape` are recorded and
 *   Sky's wildcard providers carry the native-RPC gate, so the matrix reports
 *   them as gated.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Static source inspection and matrix comparison only; the workbench,
 *   Mountain and Cocoon are not executed.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { StateAuthorityMatrix as Matrix } from "@codeeditorland/common/Generated/StateAuthority/StateAuthority.js";
import { describe, expect, it } from "vitest";

const Here = path.dirname(fileURLToPath(import.meta.url));

const SkyRoot = path.resolve(Here, "..");

const LandRoot = path.resolve(SkyRoot, "../..");

const Domain = (Name: string): any => {
	const Found = Matrix.Domains.find((Entry: any) => Entry.Domain === Name);

	expect(Found, Name).toBeDefined();

	return Found;
};

describe("state authority matrix", () => {
	it("typed projection is Rust-owned and the JS generator pair is gone", () => {
		expect(Matrix.Schema).toBe("Land.StateAuthority/1");

		expect(Matrix.Domain).toBe("Maintain.StateAuthority");

		expect(Matrix.Version).toBe("state-authority/1");

		expect(Matrix.GeneratedBy).toBe("Maintain StateAuthority");

		expect(Matrix.Regen).toBe("cargo run -q -p Maintain -- StateAuthority");

		expect(Matrix.Digest).toMatch(/^[0-9a-f]{64}$/);

		expect(Matrix.DerivedFrom.CocoonOwnershipPolicy).toBe(
			"Target/Knowledge.redb#DerivedMainThreadProtocol",
		);

		for (const Retired of [
			path.join(
				LandRoot,

				".config",

				"land",

				"state-authority",

				"Derive.mjs",
			),

			path.join(
				LandRoot,

				".config",

				"land",

				"state-authority",

				"Generate.mjs",
			),

			path.join(
				LandRoot,

				".config",

				"land",

				"generated",

				"state-authority",

				"Matrix.json",
			),
		]) {
			expect(fs.existsSync(Retired), Retired).toBe(false);
		}

	});

	it("statusbar bridge owns messages only", () => {
		const Statusbar = Domain("statusbar.entries");

		expect(Statusbar.Authority).toContain("MainThreadStatusBar");

		expect(Statusbar.Services[0].Upstream.Symbol).toBe("IStatusbarService");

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
		const Diagnostics = Domain("diagnostics.markers");

		expect(Diagnostics.Projections[0].Gate.Expression).toBe(
			"SkyDiagnosticsAdapter.NativeExtensionHostOwns()",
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

	it("decorations and terminal mirrors are gated to stock ownership", () => {
		expect(
			Domain("decorations.providers").Projections[0].Gate,
		).toMatchObject({
			Expression: "SkyDecorationsAdapter.NativeExtensionHostOwns()",

			Present: true,
		});

		expect(
			Domain("decorations.providers").CocoonOwnership.MethodNames,
		).toEqual(
			expect.arrayContaining([
				"registerDecorationProvider",

				"unregisterDecorationProvider",

				"onDidChange",
			]),
		);

		expect(Domain("decorations.providers").CocoonOwnership.Methods).toBe(3);

		expect(Domain("terminal.state").Projections[0].Gate).toMatchObject({
			Expression: "SkyTerminalAdapter.NativeExtensionHostOwns()",

			Present: true,
		});
	});

	it("reports wildcard language providers as gated against Cocoon ownership", () => {
		const Language = Domain("language.providers");

		expect(Language.Authority).toContain("MainThreadLanguageFeatures");

		expect(Language.CocoonOwnership.Set).toBe(
			"StockRendererLanguageMethods",
		);

		expect(Language.CocoonOwnership.Methods).toBeGreaterThanOrEqual(36);

		for (const Method of [
			"registerHoverProvider",

			"registerCompletionsProvider",

			"registerInlineCompletionsSupport",

			"unregister",
		]) {
			expect(Language.CocoonOwnership.MethodNames, Method).toContain(
				Method,
			);
		}

		expect(
			Language.Projections.every(
				(Entry: any) =>
					Entry.Gate.Present &&
					Entry.Gate.NativeRPC &&
					Entry.Gate.Expression ===
						"SkyLanguageFeaturesAdapter.NativeExtensionHostOwns()",
			),
		).toBe(true);

		expect(
			Language.Mirrors.every((Entry: any) =>
				Entry.Status.startsWith("gated by NativeExtensionHostOwns"),
			),
		).toBe(true);

		expect(
			Language.InstallSites.every(
				(Entry: any) => Entry.NativeGatePresent,
			),
		).toBe(true);
	});

	it("every domain carries an authority, an upstream service fact and a mirror verdict", () => {
		expect(Matrix.Schema).toBe("Land.StateAuthority/1");

		for (const Entry of Matrix.Domains) {
			expect(Entry.Authority, Entry.Domain).toBeTruthy();

			expect(Entry.Services.length, Entry.Domain).toBeGreaterThan(0);

			for (const Service of Entry.Services) {
				expect(
					Service.Present,

					`${Entry.Domain}:${Service.BagKey}`,
				).toBe(true);

				expect(
					Service.Upstream?.Symbol,

					`${Entry.Domain}:${Service.BagKey}`,
				).toBeTruthy();

				expect(Service.Upstream?.SourceSHA256).toMatch(
					/^[0-9a-f]{64}$/,
				);
			}

			expect(Entry.Mirrors.length, Entry.Domain).toBeGreaterThan(0);
		}
	});
});
