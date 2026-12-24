/**
 * # Sky/Source/Function/Sky/Bridge/Type/RendererBridgeInvoke.ts: Tauri invoke signature the bridge needs.
 *
 * @module Bridge/Type/RendererBridgeInvoke
 */

/** Tauri invoke signature the bridge needs. */
type RendererBridgeInvoke = <T = unknown>(
	Command: string,

	Args?: Record<string, unknown>,
) => Promise<T>;

export type { RendererBridgeInvoke as default };
