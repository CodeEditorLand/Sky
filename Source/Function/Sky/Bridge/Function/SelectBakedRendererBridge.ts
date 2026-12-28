/**
 * # Sky/Source/Function/Sky/Bridge/Function/SelectBakedRendererBridge.ts: compile-time renderer bridge selection.
 *
 * @module Bridge/Function/SelectBakedRendererBridge
 *
 * ## Contract
 *
 * - When the build-time `__LAND_RENDERER_BRIDGE__` define is present
 *   (`"TauriBridge" | "gRPCBridge" | "BrowserBridge"`, baked by
 *   `astro.config.ts` from the resolved `BakedRoute` through the same pure
 *   `RendererBridgeKindOf(SelectTransport(Route))` mapping), the literal
 *   comparisons fold to one factory call so Vite/Rollup drop the unused
 *   factories and their transport imports (for example `@tauri-apps/api/core`
 *   on gRPC and browser routes).
 * - When the define is absent (vitest, unbundled Node imports, explicit-route
 *   callers), falls through to `SelectRendererBridge()` unchanged.
 * - `MUST` keep the define read guarded with `typeof` so an unbundled module
 *   never throws `ReferenceError`.
 *
 * ## Limits
 *
 * - Does not compute the baked kind; `astro.config.ts` owns that and reads the
 *   same pure mapping the runtime selector uses.
 */

import type RendererBridge from "../Interface/RendererBridge.js";

import CreateBrowserBridge from "./CreateBrowserBridge.js";

import CreategRPCBridge from "./CreategRPCBridge.js";

import CreateTauriBridge from "./CreateTauriBridge.js";

import SelectRendererBridge from "./SelectRendererBridge.js";

declare const __LAND_RENDERER_BRIDGE__:
	"TauriBridge" | "gRPCBridge" | "BrowserBridge" | undefined;

/** Select the renderer bridge using the baked define when present, else the route at runtime. */
export default function SelectBakedRendererBridge(): RendererBridge {

	if (typeof __LAND_RENDERER_BRIDGE__ !== "undefined") {
		if (__LAND_RENDERER_BRIDGE__ === "gRPCBridge")

			return CreategRPCBridge();

		if (__LAND_RENDERER_BRIDGE__ === "TauriBridge")

			return CreateTauriBridge();

		if (__LAND_RENDERER_BRIDGE__ === "BrowserBridge")

			return CreateBrowserBridge();
	}

	return SelectRendererBridge();
}
