/**
 * # Sky/Source/Function/Sky/Bridge/Interface/RendererBridge.ts: one renderer bridge/host.
 *
 * @module Bridge/Interface/RendererBridge
 */

/** One renderer bridge/host: Tauri invoke/listen, `Vine.RendererService` or the browser host. */
export default interface RendererBridge {

	/** `TauriBridge` (default), `gRPCBridge` (`Transport=VineGRPC|VineGRPCWeb`) or `BrowserBridge`. */
	readonly Kind: "TauriBridge" | "GrpcBridge" | "BrowserBridge";

	/** Invoke one Tauri-shaped command (`MountainIPCInvoke`, `ResolveUIRequest`, ...). */
	Invoke<T = unknown>(
		Command: string,

		Args?: Record<string, unknown>,
	): Promise<T>;

	/** Subscribe to one event channel; resolves to the unlisten function. */
	Listen<T = unknown>(
		Channel: string,

		Handler: (Event: { payload: T }) => void,
	): Promise<() => void>;

	/** Release bridge resources (the gRPC stream/client when present). */
	Close?(): void;

	/** gRPC endpoint the bridge was configured with (gRPC routes only). */
	readonly GrpcEndpoint?: string;

	/** Per-session gRPC auth token (gRPC routes only). */
	readonly GrpcToken?: string;

	/** gRPC shell selector (`Tauri`/`Browser`/`Node`). */
	readonly GrpcShell?: string;
}
