/**
 * # Sky/Source/Function/Sky/Bridge/Function/SelectRendererBridge.ts: selects the renderer host from the resolved route.
 *
 * @module Bridge/Function/SelectRendererBridge
 */

import {
	SelectTransport,
	WindRoute,
	type Route,
} from "@codeeditorland/wind/Target/Configuration/Route.js";

import type RendererBridge from "../Interface/RendererBridge.js";

import CreateBrowserBridge from "./CreateBrowserBridge.js";

import CreategRPCBridge from "./CreategRPCBridge.js";

import CreateTauriBridge from "./CreateTauriBridge.js";

import { RendererBridgeKindOf } from "./RendererBridgeKind.js";

/**
 * Select the renderer host from the resolved route: `gRPCChannelClient`
 * (Transport `VinegRPC`/`VinegRPCWeb`) selects `gRPCBridge`; Tauri transports
 * select `TauriBridge`; every other browser route gets `BrowserBridge`.
 *
 * This is the runtime/explicit-route selector. The module-load `Renderer`
 * value goes through `SelectBakedRendererBridge`, which folds the build-time
 * `__LAND_RENDERER_BRIDGE__` define and only reaches this function when the
 * define is absent (tests, unbundled Node imports).
 */
export default function SelectRendererBridge(
	SelectedRoute: Route = WindRoute,
): RendererBridge {

	const Selection = RendererBridgeKindOf(SelectTransport(SelectedRoute));

	if (Selection === "gRPCBridge") {
		return CreategRPCBridge();
	}

	if (Selection === "TauriBridge") {
		return CreateTauriBridge();
	}

	return CreateBrowserBridge();
}
