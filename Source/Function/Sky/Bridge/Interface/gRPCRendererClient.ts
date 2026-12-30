/**
 * # Sky/Source/Function/Sky/Bridge/Interface/gRPCRendererClient.ts: structural RendererService client used by gRPCBridge.
 *
 * @module Bridge/Interface/gRPCRendererClient
 */

/** Structural RendererService client used by `gRPCBridge` (Wind's `gRPCChannelClient`). */
export default interface gRPCRendererClient {

	Call<T = unknown>(
		Method: string,

		Params?: unknown,

		Options?: Record<string, unknown>,
	): Promise<T>;

	Notify(Method: string, Params?: unknown): Promise<void>;

	OpenStream?(Handlers?: Record<string, unknown>): {
		readonly ChannelID?: number;

		Call<T = unknown>(
			Method: string,

			Params?: unknown,

			Options?: Record<string, unknown>,
		): Promise<T>;

		Notify(Method: string, Params?: unknown): Promise<void>;

		Cancel?(CorrelationID: string): void;

		Dispose(): void;
	};

	Watch(
		Filter: string,

		Handler: (Event: {
			Method: string;

			Payload: unknown;

			ChannelID: number;
		}) => void,
	): { dispose(): void };

	Cancel?(CorrelationIDOrIdentifier: string | number): Promise<void>;

	IdentifierOf?(CorrelationID: string): number | undefined;

	CorrelationOf?(Identifier: number): string | undefined;

	dispose?(): void;
}
