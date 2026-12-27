/**
 * # Sky/Test/RendererBridgeDefine.test.ts: baked renderer-bridge kind mapping and define contract.
 *
 * @module Test/RendererBridgeDefine
 *
 * ## Contract
 *
 * - `RendererBridgeKindOf` maps Wind's transport selection to exactly one
 *   bridge kind: `gRPCChannelClient` → `gRPCBridge`; Tauri renderer or Tauri
 *   main-process service → `TauriBridge`; every other transport →
 *   `BrowserBridge`.
 * - `astro.config.ts` bakes `__LAND_RENDERER_BRIDGE__` from
 *   `RendererBridgeKindOf(SelectTransport(BakedRoute))` — the same pure mapping
 *   the runtime selector uses.
 * - `Renderer.ts` (the module-load value) imports `SelectBakedRendererBridge`,
 *   which reads the define with a `typeof` guard, folds to one factory call
 *   when the define is present and only falls back to `SelectRendererBridge`
 *   when it is absent. `SelectRendererBridge` keeps the explicit-route
 *   runtime selection for tests and unbundled callers.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Static source/config inspection plus the pure mapping; no Vite/Rollup
 *   build is run here, so the actual chunk contents are a post-resume
 *   verification step (see the build-paused report).
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { RendererBridgeKindOf } from "../Source/Function/Sky/Bridge/Function/RendererBridgeKind.js";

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

describe("baked renderer bridge kind", () => {
	it("maps gRPC transports to gRPCBridge", () => {
		expect(
			RendererBridgeKindOf({
				MainProcessService: "gRPCChannelClient",

				Renderer: "VinegRPC",
			}),
		).toBe("gRPCBridge");

		expect(
			RendererBridgeKindOf({
				MainProcessService: "gRPCChannelClient",

				Renderer: "VinegRPCWeb",
			}),
		).toBe("gRPCBridge");
	});

	it("maps Tauri transports to TauriBridge", () => {
		expect(
			RendererBridgeKindOf({
				MainProcessService: "TauriMainProcessService",

				Renderer: "TauriEvents",
			}),
		).toBe("TauriBridge");

		expect(
			RendererBridgeKindOf({
				MainProcessService: "TauriMainProcessService",

				Renderer: "TauriChannel",
			}),
		).toBe("TauriBridge");

		expect(
			RendererBridgeKindOf({
				MainProcessService: "TauriChannelClient",

				Renderer: "TauriChannel",
			}),
		).toBe("TauriBridge");
	});

	it("maps every other transport to BrowserBridge", () => {
		for (const Selection of [
			{ MainProcessService: "None", Renderer: "ServerWS" },

			{ MainProcessService: "None", Renderer: "WebSocketDirect" },

			{ MainProcessService: "None", Renderer: "ElectronIPC" },

			{ MainProcessService: "None", Renderer: "None" },
		]) {
			expect(RendererBridgeKindOf(Selection)).toBe("BrowserBridge");
		}
	});

	it("bakes __LAND_RENDERER_BRIDGE__ in astro.config.ts from the shared mapping", () => {
		const Config = fs.readFileSync(
			path.join(SkyRoot, "astro.config.ts"),
			"utf8",
		);

		expect(Config).toContain(
			'import SelectTransport from "../Wind/Source/Configuration/Route/Plan/SelectTransport"',
		);

		expect(Config).toContain(
			'import { RendererBridgeKindOf } from "./Source/Function/Sky/Bridge/Function/RendererBridgeKind"',
		);

		expect(Config).toContain(
			"const BakedRendererBridge = RendererBridgeKindOf(SelectTransport(BakedRoute));",
		);

		expect(Config).toContain(
			"__LAND_RENDERER_BRIDGE__: JSON.stringify(BakedRendererBridge)",
		);
	});

	it("splits the baked selector from the runtime route selector", () => {
		const Renderer = Read("Value/Renderer.ts");

		expect(Renderer).toContain(
			'import SelectBakedRendererBridge from "../Function/SelectBakedRendererBridge.js"',
		);

		expect(Renderer).not.toContain("SelectRendererBridge.js");

		const Baked = Read("Function/SelectBakedRendererBridge.ts");

		expect(Baked).toContain(
			'typeof __LAND_RENDERER_BRIDGE__ !== "undefined"',
		);

		expect(Baked).toContain(
			'if (__LAND_RENDERER_BRIDGE__ === "gRPCBridge") return CreategRPCBridge();',
		);

		expect(Baked).toContain(
			'if (__LAND_RENDERER_BRIDGE__ === "TauriBridge") return CreateTauriBridge();',
		);

		expect(Baked).toContain(
			'return CreateBrowserBridge();',
		);

		expect(Baked).toContain("return SelectRendererBridge();");

		const Runtime = Read("Function/SelectRendererBridge.ts");

		expect(Runtime).toContain(
			"RendererBridgeKindOf(SelectTransport(SelectedRoute))",
		);

		const Functions = Read("Function.ts");

		expect(Functions).toContain("SelectBakedRendererBridge");

		expect(Functions).toContain("RendererBridgeKindOf");
	});
});
