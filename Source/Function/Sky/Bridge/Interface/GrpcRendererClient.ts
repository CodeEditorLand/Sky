/**
 * # Sky/Source/Function/Sky/Bridge/Interface/GrpcRendererClient.ts: structural RendererService client used by GrpcBridge.
 *
 * @module Bridge/Interface/GrpcRendererClient
 */

/** Structural RendererService client used by `GrpcBridge` (Wind's `GrpcChannelClient`). */
export default interface GrpcRendererClient {
	Call<T = unknown>(
		Method: string,

		Params?: unknown,

		Options?: Record<string, unknown>,
	): Promise<T>;

	Notify(Method: string, Params?: unknown): Promise<void>;

	OpenStream?(Handlers?: Record<string, unknown>): {
		Call<T = unknown>(
			Method: string,

			Params?: unknown,

			Options?: Record<string, unknown>,
		): Promise<T>;

		Notify(Method: string, Params?: unknown): Promise<void>;

		Dispose(): void;
	};

	Watch(
		Filter: string,

		Handler: (Event: {
			Method: string;

			Payload: unknown;

			ChannelId: number;
		}) => void,
	): { dispose(): void };

	dispose?(): void;
}
