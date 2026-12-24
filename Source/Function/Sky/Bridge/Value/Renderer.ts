/**
 * # Sky/Source/Function/Sky/Bridge/Value/Renderer.ts: the route-selected renderer host.
 *
 * @module Bridge/Value/Renderer
 */

import SelectRendererBridge from "../Function/SelectRendererBridge.js";

/** The route-selected renderer host (Tauri default; gRPC on VineGRPC routes; browser otherwise). */
const Renderer = SelectRendererBridge();

export default Renderer;
