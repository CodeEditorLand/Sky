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
 * - The five Sky bridge installers that skip legacy shims in native-RPC mode
 *   go through the accessor and never read the runtime global directly.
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

	it("is the only reader of the runtime flag; every installer uses the accessor", () => {
		const Installers = [
			"Function/InstallSkyBridge.ts",
			"InstallCommands.ts",
			"InstallEditorAndOutput.ts",
			"InstallEditorOperations.ts",
			"InstallTaskService.ts",
		];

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
