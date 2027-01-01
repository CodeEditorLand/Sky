/**
 * # Sky/Test/TrustAndSettingsSync.test.ts: workbench trust enablement and truthful Settings Sync capability.
 *
 * @module Test/TrustAndSettingsSync
 *
 * ## Contract
 *
 * - `every shell enables workspace trust`: every Sky shell page (including
 *   `pages/index.astro`) derives `enableWorkspaceTrust` from
 *   `WorkbenchCapabilityOf(Variant)` and the cell is `Stock`, so the stock
 *   workbench trust flow runs (`WorkspaceTrustEnablementService` reads the
 *   upstream `security.workspace.trust.enabled` default `true`). No shell keeps
 *   a literal `enableWorkspaceTrust: false`.
 * - `every shell derives settings sync`: `settingsSyncOptions.enabled` is the
 *   `SettingsSync` capability cell; while `Public/product.json` declares
 *   `configurationSync.store: null` and the stock desktop shared-process engine
 *   is not hosted, the cell is `Disabled` with a reason naming the missing store
 *   backend - never a silent `false`.
 * - `MUST` fail if a shell hardcodes a disabled flag, if any shell variant
 *   reports workspace trust as disabled, or if the product store and the
 *   capability cell disagree.
 *
 * ## Limits
 *
 * - Reads repository files and the typed capability owner; does not launch the
 *   workbench. Mountain's trust provider tests cover the Rust trust owner.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import WorkbenchCapabilityOf from "../Source/Shell/RouteShell/Derive/WorkbenchCapabilityOf.js";

import Variants from "../Source/Shell/RouteShell/Value/Variants.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const Root = path.resolve(Here, "..");

const Shells = [
	"Source/pages/index.astro",

	"Source/Shell/Browser.astro",

	"Source/Shell/BrowserProxy.astro",

	"Source/Shell/Electron.astro",

	"Source/Shell/Mountain.astro",
];

describe("Sky workbench trust and Settings Sync capability", () => {
	it("every shell variant enables the stock workspace trust flow", () => {
		for (const Variant of Variants) {
			expect(WorkbenchCapabilityOf(Variant).WorkspaceTrust).toBe("Stock");
		}
	});

	it("every variant reports truthful Settings Sync capability", () => {
		const Product = JSON.parse(
			fs.readFileSync(path.join(Root, "Public/product.json"), "utf8"),
		) as Record<string, unknown>;

		const StoreConfigured =
			Product["configurationSync.store"] !== null &&
			Product["configurationSync.store"] !== undefined;

		for (const Variant of Variants) {
			const Capability = WorkbenchCapabilityOf(Variant);

			if (StoreConfigured && Capability.SettingsSync === "Disabled") {
				expect(Capability.SettingsSyncReason).not.toContain(
					"configurationSync.store is null",
				);
			}

			if (!StoreConfigured) {
				expect(Capability.SettingsSync).toBe("Disabled");

				expect(Capability.SettingsSyncReason).toContain(
					"configurationSync.store is null",
				);
			}

			expect(Capability.SettingsSyncReason.length).toBeGreaterThan(0);
		}
	});

	it("every shell derives both flags from the capability cell", () => {
		for (const Shell of Shells) {
			const Source = fs.readFileSync(path.join(Root, Shell), "utf8");

			expect(Source).toContain("WorkbenchCapabilityOf(");

			expect(Source).toMatch(
				/enableWorkspaceTrust:\s*Capability\.WorkspaceTrust\s*===\s*"Stock"/,
			);

			expect(Source).toMatch(
				/settingsSyncOptions:\s*\{\s*enabled:\s*Capability\.SettingsSync\s*===\s*"Stock"\s*\}/,
			);

			expect(Source).not.toMatch(/enableWorkspaceTrust:\s*false/);

			expect(Source).not.toMatch(/settingsSyncOptions:\s*\{\s*enabled:\s*false/);
		}
	});
});
