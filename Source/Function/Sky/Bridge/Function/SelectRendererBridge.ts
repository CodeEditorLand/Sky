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

/**
 * Select the renderer host from the resolved route: `gRPCChannelClient`
 * (Transport `VineGRPC`/`VineGRPCWeb`) selects `gRPCBridge`; Tauri transports
 * select `TauriBridge`; every other browser route gets `BrowserBridge`.
 */
export default function SelectRendererBridge(
	SelectedRoute: Route = WindRoute,
): RendererBridge {

	const Selection = SelectTransport(SelectedRoute);

	if (Selection.MainProcessService === "GrpcChannelClient") {
		return CreategRPCBridge();
	}

	if (
		Selection.Renderer === "TauriChannel" ||
		Selection.Renderer === "TauriEvents" ||
		Selection.MainProcessService === "TauriChannelClient" ||
		Selection.MainProcessService === "TauriMainProcessService"
	) {
		return CreateTauriBridge();
	}

	return CreateBrowserBridge();
}
