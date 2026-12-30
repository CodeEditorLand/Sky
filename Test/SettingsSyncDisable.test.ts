/**
 * # Sky/Test/SettingsSyncDisable.test.ts: Settings Sync is explicitly disabled in the product configuration.
 *
 * @module Test/SettingsSyncDisable
 *
 * ## Contract
 *
 * - `product.json declares no sync store`: `Public/product.json` carries the
 *   explicit `"configurationSync.store": null` key. The stock workbench's
 *   `AbstractUserDataSyncStoreManagementService` maps a falsy store to
 *   `userDataSyncStore === undefined`, so `UserDataSyncWorkbenchService.enabled`
 *   is false, the user-data-sync workbench contribution registers no actions
 *   or views, and the Accounts menu exposes no Settings Sync entry.
 * - `every shell disables web sync`: every Sky page or shell that emits the
 *   `vscode-workbench-web-configuration` meta sets
 *   `settingsSyncOptions: { enabled: false }`; the browser workbench's
 *   `webUserDataSyncEnablementService` therefore reports disabled.
 * - `MUST` fail if the explicit null store or any shell's disabled option is
 *   removed; no silent skip.
 *
 * ## Limits
 *
 * - Reads repository files; does not launch the workbench or exercise the
 *   Mountain sync channel handler (its own Rust tests cover the disabled
 *   channel responses).
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const Here = path.dirname(fileURLToPath(import.meta.url));

const Root = path.resolve(Here, "..");

const Shells = [
	"Source/pages/index.astro",

	"Source/Shell/Browser.astro",

	"Source/Shell/BrowserProxy.astro",

	"Source/Shell/Electron.astro",

	"Source/Shell/Mountain.astro",
];

describe("Sky Settings Sync disable", () => {
	it("product.json explicitly declares no sync store", () => {
		const Product = JSON.parse(
			fs.readFileSync(path.join(Root, "Public/product.json"), "utf8"),
		) as Record<string, unknown>;

		expect(
			Object.prototype.hasOwnProperty.call(Product, "configurationSync.store"),
		).toBe(true);

		expect(Product["configurationSync.store"]).toBeNull();
	});

	it("every workbench shell disables web sync options", () => {
		for (const Shell of Shells) {
			const Source = fs.readFileSync(path.join(Root, Shell), "utf8");

			expect(Source).toMatch(
				/settingsSyncOptions:\s*\{\s*enabled:\s*false\s*\}/,
			);
		}
	});
});
