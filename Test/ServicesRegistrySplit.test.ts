/**
 * # Sky/Test/ServicesRegistrySplit.test.ts: compact service keys/reader stay eager while the service row table stays lazy.
 *
 * @module Test/ServicesRegistrySplit
 *
 * ## Contract
 *
 * - `Services.Registry.ts` exports only `CelServiceKey`, `CelServiceKeyName`
 *   and `ReadCelService`; `CelServiceEntry`, `CelServiceRegistry` and
 *   `LookupCelService` live in `Services.Table.ts`.
 * - `Services.Table.ts` rows cover every generated key exactly once and
 *   `LookupCelService` resolves the same row as a direct registry search.
 * - The startup bridge installer and bundled Electron entry import only the
 *   compact `Services.Registry.ts`, never the row table.
 *
 * ## Limits
 *
 * - Static layout, module identity and lookup behavior; the Maintain Services
 *   generator owns the emitted bytes and its drift test covers them.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import * as ServicesRegistry from "../Source/Function/Sky/Bridge/Services.Registry.js";
import * as ServicesTable from "../Source/Function/Sky/Bridge/Services.Table.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "..", "..", "..");

const Read = (...Parts: string[]): string =>
	fs.readFileSync(path.join(LandRoot, ...Parts), "utf8");

describe("Services registry split layout", () => {
	it("keeps keys and the live-bag reader in the compact registry", () => {
		expect(typeof ServicesRegistry.ReadCelService).toBe("function");

		expect(Object.keys(ServicesRegistry.CelServiceKey).length).toBe(135);

		expect("CelServiceRegistry" in ServicesRegistry).toBe(false);

		expect("LookupCelService" in ServicesRegistry).toBe(false);

		const Bag = { Notification: { Ready: true } };

		expect(
			ServicesRegistry.ReadCelService(
				ServicesRegistry.CelServiceKey.Notification,

				Bag,
			),
		).toBe(Bag.Notification);

		expect(ServicesRegistry.ReadCelService(undefined, Bag)).toBe(Bag);
	});

	it("keeps the service row table and lookup in Services.Table.ts", () => {
		expect(ServicesTable.CelServiceRegistry.length).toBe(
			Object.keys(ServicesRegistry.CelServiceKey).length,
		);

		expect(
			ServicesTable.LookupCelService(
				ServicesRegistry.CelServiceKey.Notification,
			),
		).toEqual(
			ServicesTable.CelServiceRegistry.find(
				(Each) =>
					Each.Key === ServicesRegistry.CelServiceKey.Notification,
			),
		);

		for (const Row of ServicesTable.CelServiceRegistry) {
			expect(Row.Key in ServicesRegistry.CelServiceKey).toBe(true);
		}

		for (const Key of Object.values(ServicesRegistry.CelServiceKey)) {
			expect(ServicesTable.LookupCelService(Key)).toEqual(
				ServicesTable.CelServiceRegistry.find(
					(Each) => Each.Key === Key,
				),
			);
		}
	});

	it("imports only the compact registry from startup entries", () => {
		const ReadSkyBridge = (Directory: string): string =>
			fs
				.readdirSync(Directory, { withFileTypes: true })
				.map((Entry) => {
					const Full = path.join(Directory, Entry.name);

					return Entry.isDirectory()
						? ReadSkyBridge(Full)
						: fs.readFileSync(Full, "utf8");
				})
				.join("\n");

		const Installer = ReadSkyBridge(
			path.join(
				LandRoot,

				"Element",

				"Sky",

				"Source",

				"Function",

				"Sky",

				"Bridge",

				"Function",

				"InstallSkyBridge",
			),
		);

		expect(Installer).toContain('from "../../../Services.Registry.js"');

		expect(Installer).not.toContain("Services.Table.js");

		const Entry = Read(
			"Element",

			"Sky",

			"Source",

			"Workbench",

			"Bundled",

			"Electron",

			"Entry.ts",
		);

		expect(Entry).toContain(
			'from "../../../Function/Sky/Bridge/Services.Registry.js"',
		);

		expect(Entry).not.toContain("Services.Table.js");
	});
});
