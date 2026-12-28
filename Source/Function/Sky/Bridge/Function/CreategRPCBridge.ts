/**
 * # Sky/Source/Function/Sky/Bridge/Function/CreategRPCBridge.ts: builds the RendererService bridge.
 *
 * @module Bridge/Function/CreategRPCBridge
 */

import { WindRoute } from "@codeeditorland/wind/Target/Configuration/Route.js";

import type gRPCRendererClient from "../Interface/gRPCRendererClient.js";

import type RendererBridge from "../Interface/RendererBridge.js";

import ResolveTauriInvoke from "./ResolveTauriInvoke.js";

/**
 * Resolve the renderer gRPC endpoint/token/shell injected by Mountain's
 * `WindowBuild` initialization script (`window.__LAND_GRPC_*`), a host object,
 * or Wind's route. The token never comes from the page URL. The
 * process-environment fallback belongs to Wind's gRPC channel client, which
 * applies it only for options this bridge leaves unset.
 */
function ResolvegRPCClientOptions(): Record<string, unknown> | undefined {

	try {
		const Host = globalThis as {
			__LAND_GRPC_ENDPOINT__?: unknown;

			__LAND_GRPC_TOKEN__?: unknown;

			__LAND_GRPC_SHELL__?: unknown;

			__LAND_GRPC_CA__?: unknown;

			__LAND_HOST__?: {
				gRPCEndpoint?: unknown;

				gRPCToken?: unknown;
			};
		};

		const Endpoint =
			typeof Host.__LAND_GRPC_ENDPOINT__ === "string"
				? Host.__LAND_GRPC_ENDPOINT__
				: typeof Host.__LAND_HOST__?.gRPCEndpoint === "string"
					? Host.__LAND_HOST__.gRPCEndpoint
					: undefined;

		const Token =
			typeof Host.__LAND_GRPC_TOKEN__ === "string"
				? Host.__LAND_GRPC_TOKEN__
				: typeof Host.__LAND_HOST__?.gRPCToken === "string"
					? Host.__LAND_HOST__.gRPCToken
					: undefined;

		const CaPath =
			typeof Host.__LAND_GRPC_CA__ === "string"
				? Host.__LAND_GRPC_CA__
				: undefined;

		const Shell =
			typeof Host.__LAND_GRPC_SHELL__ === "string"
				? Host.__LAND_GRPC_SHELL__
				: WindRoute.Shell;

		const Options: Record<string, unknown> = {};

		if (Endpoint) Options["Endpoint"] = Endpoint;

		if (Token) Options["Token"] = Token;

		if (CaPath) Options["CaPath"] = CaPath;

		if (Shell) Options["Shell"] = Shell;

		return Object.keys(Options).length > 0 ? Options : undefined;
	} catch {
		/* swallow-policy: justified expected host probe fallback */
		return undefined;
	}
}

/** Load Wind's RendererService client only when the gRPC bridge is actually selected. */
async function LoadgRPCRendererClient(): Promise<gRPCRendererClient> {

	const Module =
		(await import("@codeeditorland/wind/Target/Service/gRPCChannelClient.js")) as {
			CreategRPCChannelClient: (
				Options?: Record<string, unknown>,
			) => gRPCRendererClient;
		};

	return Module.CreategRPCChannelClient(ResolvegRPCClientOptions());
}

/**
 * Build the RendererService bridge: `MountainIPCInvoke` maps to
 * `RendererService.Call` (or the `OpenStream` session when the client exposes
 * one), `Listen` maps to `RendererService.Watch`, and Tauri-only commands fall
 * back to the Tauri host when present (VinegRPC on Tauri) or to `Call` with
 * the command name.
 */
export default function CreategRPCBridge(
	Client?: gRPCRendererClient | (() => Promise<gRPCRendererClient>),
): RendererBridge {

	let Resolved: gRPCRendererClient | undefined;

	let Pending: Promise<gRPCRendererClient> | undefined;

	let Stream:
		ReturnType<NonNullable<gRPCRendererClient["OpenStream"]>> | undefined;

	const GetClient = async (): Promise<gRPCRendererClient> => {
		if (Resolved) return Resolved;

		if (!Pending) {
			Pending =
				typeof Client === "function"
					? Client()

					: Promise.resolve(Client ?? LoadgRPCRendererClient());
		}

		Resolved = await Pending;

		return Resolved;
	};

	return {
		Close: () => {
			try {
				Stream?.Dispose();
			} catch {}

			Stream = undefined;

			try {
				Resolved?.dispose?.();
			} catch {}

			Resolved = undefined;

			Pending = undefined;
		},

		Invoke: async <T>(
			Command: string,

			Args?: Record<string, unknown>,
		): Promise<T> => {
			const ClientInstance = await GetClient();

			if (Command === "MountainIPCInvoke") {
				const Method = String(Args?.["method"] ?? "");

				const Params = Args?.["params"] ?? [];

				const CorrelationID =
					typeof Args?.["correlationID"] === "string" &&
					Args["correlationID"].length > 0
						? Args["correlationID"]
						: undefined;

				const Options =
					CorrelationID === undefined ? undefined : { CorrelationID };

				const Open = ClientInstance.OpenStream;

				if (Open) {
					Stream ??= Open.call(ClientInstance);

					return Stream.Call<T>(Method, Params, Options);
				}

				return ClientInstance.Call<T>(Method, Params, Options);
			}

			// Tauri-only commands (`ResolveUIRequest`, `RenderDevLog`,
			// `DispatchFrontendCommand`): keep the Tauri host when one exists
			// (VinegRPC on Tauri); a pure browser host maps the command name
			// onto a RendererService call instead of silently dropping it.
			const Tauri = ResolveTauriInvoke();

			if (Tauri) return Tauri<T>(Command, Args);

			return ClientInstance.Call<T>(Command, [Args ?? {}]);
		},

		Kind: "gRPCBridge",

		Listen: async <T>(
			Channel: string,

			Handler: (Event: { payload: T }) => void,
		) => {
			const Subscription = (await GetClient()).Watch(
				Channel,

				(Event) => Handler({ payload: Event.Payload as T }),
			);

			return () => Subscription.dispose();
		},
	};
}
