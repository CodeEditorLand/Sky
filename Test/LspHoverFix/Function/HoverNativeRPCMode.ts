/**
 * # Sky/Test/LspHoverFix/Function/HoverNativeRPCMode.ts: test body for hover yielding to the stock renderer under native extension-host RPC.
 *
 * @module Test/LspHoverFix/Function/HoverNativeRPCMode
 */

import { expect, vi } from "vitest";

import InstallLanguageFeatures from "../../../Source/Function/Sky/Bridge/InstallLanguageFeatures.js";

import { InstallFakeDOM, InstallFakeServices } from "../../FakeBridge.js";

import Global from "../Value/Global.js";

import BuildServices from "./BuildServices.js";

/** Assert InstallLanguageFeatures yields to the stock renderer under native extension-host RPC. */
export default async (): Promise<void> => {
	// Enable native RPC mode
	Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

	InstallFakeDOM();

	const { Registries, Services } = BuildServices();
	InstallFakeServices(Services);

	const Invoke = vi.fn(async () => undefined);

	// Under native RPC, InstallLanguageFeatures should yield to stock renderer
	await InstallLanguageFeatures({
		GetServices: () => Services,
		Invoke,
	});

	// No providers should be registered (stock renderer owns them)
	expect(Registries["hoverProvider"]!.register).not.toHaveBeenCalled();

	// But the hover handler for round-trip commands (apply-text-edits) should still work
	// This is tested in EditorStateSingleWriter.test.ts
	expect(Global.__LAND_EXTHOST_NATIVE_RPC__).toBe(true);
};
