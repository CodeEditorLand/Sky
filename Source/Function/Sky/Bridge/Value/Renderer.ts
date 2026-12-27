/**
 * # Sky/Source/Function/Sky/Bridge/Value/Renderer.ts: the route-selected renderer host.
 *
 * @module Bridge/Value/Renderer
 */

import SelectBakedRendererBridge from "../Function/SelectBakedRendererBridge.js";

/** The selected renderer host (baked define when present; Tauri default, gRPC on VinegRPC routes, browser otherwise). */
const Renderer = SelectBakedRendererBridge();

export default Renderer;
