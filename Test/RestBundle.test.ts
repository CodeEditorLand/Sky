/**
 * # Sky/Test/RestBundle.test.ts: pins the `runtime.vscodeFileRoot` contract
 *
 * @module RestBundle Tests
 *
 * ## Contract
 *
 * - In `bundled` mode `runtime.vscodeFileRoot` is the bundle mount and must be
 *   under `base`; `/Static/Application/` is rejected.
 * - `RestBundleRuntime` rebases a bundled root under `manifest.base` to the
 *   `/RestBundle/<variant>/` mount and keeps runtime-only asset URLs outside
 *   that base unchanged.
 * - In `modules` mode `/Static/Application/` stays valid and unrebased.
 *
 * ## Limits
 *
 * - Validates manifests in memory; it does not read a manifest from disk or
 *   run the Rest/Maintain producers.
 */

import { describe, expect, it } from "vitest";

import {
	RestBundleRuntime,
	ValidateRestBundleManifest,
} from "../Source/Function/RestBundle.js";

const Sha = "0".repeat(64);

const BundledManifest = (VscodeFileRoot: string) => ({
	base: "/RestBundle/electron/",
	entry: "workbench.entry.js",
	files: [
		{
			bytes: 1,
			kind: "entry",
			path: "workbench.entry.js",
			sha256: Sha,
		},
	],
	mode: "bundled",
	runtime: {
		nls: "/Static/Application/vs/nls.js",
		product: "/Static/Application/product.json",
		vscodeFileRoot: VscodeFileRoot,
		workerBase: "/Worker.js",
	},
	schema: "land.rest.bundle.v1",
	variant: "electron",
});

const ModulesManifest = () => ({
	base: "/Static/Application/",
	entry: "vs/code/browser/workbench/workbench.js",
	files: [],
	mode: "modules",
	runtime: { vscodeFileRoot: "/Static/Application/" },
	schema: "land.rest.bundle.v1",
	variant: "workbench",
});

describe("RestBundle", () => {
	it("accepts the bundled bundle mount as runtime.vscodeFileRoot", () => {
		const Manifest = ValidateRestBundleManifest(
			BundledManifest("/RestBundle/electron/"),

			"/Bundle/electron/manifest.json",
		);

		const Runtime = RestBundleRuntime(
			Manifest,

			"/Bundle/electron/manifest.json",
		);

		expect(Runtime.Base).toBe("/RestBundle/electron/");

		expect(Runtime.VscodeFileRoot).toBe("/RestBundle/electron/");

		expect(Runtime.Nls).toBe("/Static/Application/vs/nls.js");

		expect(Runtime.Product).toBe("/Static/Application/product.json");
	});

	it("rejects the unbundled root in bundled mode", () => {
		expect(() =>
			ValidateRestBundleManifest(
				BundledManifest("/Static/Application/"),

				"/Bundle/electron/manifest.json",
			),
		).toThrow(/must be under base/);
	});

	it("rebases a bundled root below base", () => {
		const Manifest = ValidateRestBundleManifest(
			BundledManifest("/RestBundle/electron/vs/"),

			"/Bundle/electron/manifest.json",
		);

		const Runtime = RestBundleRuntime(
			Manifest,

			"/Bundle/electron/manifest.json",
		);

		expect(Runtime.VscodeFileRoot).toBe("/RestBundle/electron/vs/");
	});

	it("resolves a relative bundled root against base", () => {
		const Manifest = ValidateRestBundleManifest(
			BundledManifest("vs/"),

			"/Bundle/electron/manifest.json",
		);

		const Runtime = RestBundleRuntime(
			Manifest,

			"/Bundle/electron/manifest.json",
		);

		expect(Runtime.VscodeFileRoot).toBe("/RestBundle/electron/vs/");
	});

	it("keeps the modules-mode root unrebased", () => {
		const Manifest = ValidateRestBundleManifest(
			ModulesManifest(),

			"/Static/Application/manifest.json",
		);

		const Runtime = RestBundleRuntime(
			Manifest,

			"/Static/Application/manifest.json",
		);

		expect(Runtime.Base).toBe("/Static/Application/");

		expect(Runtime.VscodeFileRoot).toBe("/Static/Application/");
	});
});
