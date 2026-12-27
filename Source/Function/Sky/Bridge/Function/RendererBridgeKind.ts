/**
 * # Sky/Source/Function/Sky/Bridge/Function/RendererBridgeKind.ts: pure route → renderer bridge kind mapping.
 *
 * @module Bridge/Function/RendererBridgeKind
 *
 * ## Contract
 *
 * - `RendererBridgeKindOf(Selection)` maps Wind's `SelectTransport` result to
 *   the one renderer bridge kind: `GrpcChannelClient` selects `GrpcBridge`;
 *   a Tauri renderer (`TauriChannel`/`TauriEvents`) or a Tauri main-process
 *   service (`TauriChannelClient`/`TauriMainProcessService`) selects
 *   `TauriBridge`; every other transport selects `BrowserBridge`.
 * - Pure: no module-level state, no imports of bridge factories or Tauri, so
 *   both the runtime selector and `astro.config.ts` (which bakes
 *   `__LAND_RENDERER_BRIDGE__` from the resolved route) read one mapping.
 *
 * ## Limits
 *
 * - Does not resolve a route itself; callers pass `SelectTransport(Route)`.
 */

/** The renderer bridge kinds the route can select. */
export type RendererBridgeKind = "TauriBridge" | "GrpcBridge" | "BrowserBridge";

/** The transport fields of Wind's `SelectTransport` result this mapping reads. */
export type TransportSelectionLike = {
	readonly MainProcessService: string;

	readonly Renderer: string;
};

/** Map one transport selection to its renderer bridge kind. */
export function RendererBridgeKindOf(
	Selection: TransportSelectionLike,
): RendererBridgeKind {
	if (Selection.MainProcessService === "GrpcChannelClient") {
		return "GrpcBridge";
	}

	if (
		Selection.Renderer === "TauriChannel" ||
		Selection.Renderer === "TauriEvents" ||
		Selection.MainProcessService === "TauriChannelClient" ||
		Selection.MainProcessService === "TauriMainProcessService"
	) {
		return "TauriBridge";
	}

	return "BrowserBridge";
}
