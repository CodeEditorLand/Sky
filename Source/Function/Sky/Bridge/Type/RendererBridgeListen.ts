/**
 * # Sky/Source/Function/Sky/Bridge/Type/RendererBridgeListen.ts: Tauri listen signature the bridge needs.
 *
 * @module Bridge/Type/RendererBridgeListen
 */

/** Tauri listen signature the bridge needs. */
type RendererBridgeListen = (
	Event: string,

	Handler: (Event: { payload: any }) => void,
) => Promise<() => void>;

export type { RendererBridgeListen as default };
