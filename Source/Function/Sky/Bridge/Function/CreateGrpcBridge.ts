/**
 * # Sky/Source/Function/Sky/Bridge/Function/CreateGrpcBridge.ts: builds the RendererService bridge.
 *
 * @module Bridge/Function/CreateGrpcBridge
 */

import { WindRoute } from "@codeeditorland/wind/Target/Configuration/Route.js";

import type GrpcRendererClient from "../Interface/GrpcRendererClient.js";

import type RendererBridge from "../Interface/RendererBridge.js";

import ResolveTauriInvoke from "./ResolveTauriInvoke.js";

/**
 * Resolve the renderer gRPC endpoint/token/shell injected by Mountain's
 * `WindowBuild` initialization script (`window.__LAND_GRPC_*`), a host object,
 * or the process environment. The token never comes from the page URL.
 */
function ResolveGrpcClientOptions(): Record<string, unknown> | undefined {
	try {
		const Host = globalThis as {
			__LAND_GRPC_ENDPOINT__?: unknown;

			__LAND_GRPC_TOKEN__?: unknown;

			__LAND_GRPC_SHELL__?: unknown;

			__LAND_GRPC_CA__?: unknown;

			__LAND_HOST__?: {
				GrpcEndpoint?: unknown;

				GrpcToken?: unknown;
			};

			process?: { env?: Record<string, string | undefined> };
		};

		const Env = Host.process?.env ?? {};

		const Endpoint =
			typeof Host.__LAND_GRPC_ENDPOINT__ === "string"
				? Host.__LAND_GRPC_ENDPOINT__
				: typeof Host.__LAND_HOST__?.GrpcEndpoint === "string"
					? Host.__LAND_HOST__.GrpcEndpoint
					: Env["LAND_MOUNTAIN_GRPC"];

		const Token =
			typeof Host.__LAND_GRPC_TOKEN__ === "string"
				? Host.__LAND_GRPC_TOKEN__
				: typeof Host.__LAND_HOST__?.GrpcToken === "string"
					? Host.__LAND_HOST__.GrpcToken
					: Env["VINE_AUTH_TOKEN"];

		const CaPath =
			typeof Host.__LAND_GRPC_CA__ === "string"
				? Host.__LAND_GRPC_CA__
				: Env["LAND_MOUNTAIN_GRPC_CA"];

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
		return undefined;
	}
}

/** Load Wind's RendererService client only when the gRPC bridge is actually selected. */
async function LoadGrpcRendererClient(): Promise<GrpcRendererClient> {
	const Module =
		(await import("@codeeditorland/wind/Target/Service/GrpcChannelClient.js")) as {
			CreateGrpcChannelClient: (
				Options?: Record<string, unknown>,
			) => GrpcRendererClient;
		};

	return Module.CreateGrpcChannelClient(ResolveGrpcClientOptions());
}

/**
 * Build the RendererService bridge: `MountainIPCInvoke` maps to
 * `RendererService.Call` (or the `OpenStream` session when the client exposes
 * one), `Listen` maps to `RendererService.Watch`, and Tauri-only commands fall
 * back to the Tauri host when present (VineGRPC on Tauri) or to `Call` with
 * the command name.
 */
export default function CreateGrpcBridge(
	Client?: GrpcRendererClient | (() => Promise<GrpcRendererClient>),
): RendererBridge {
	let Resolved: GrpcRendererClient | undefined;

	let Pending: Promise<GrpcRendererClient> | undefined;

	let Stream:
		ReturnType<NonNullable<GrpcRendererClient["OpenStream"]>> | undefined;

	const GetClient = async (): Promise<GrpcRendererClient> => {
		if (Resolved) return Resolved;

		if (!Pending) {
			Pending =
				typeof Client === "function"
					? Client()
					: Promise.resolve(Client ?? LoadGrpcRendererClient());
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
					typeof Args?.["correlationId"] === "string" &&
					Args["correlationId"].length > 0
						? Args["correlationId"]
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
			// (VineGRPC on Tauri); a pure browser host maps the command name
			// onto a RendererService call instead of silently dropping it.
			const Tauri = ResolveTauriInvoke();

			if (Tauri) return Tauri<T>(Command, Args);

			return ClientInstance.Call<T>(Command, [Args ?? {}]);
		},

		Kind: "GrpcBridge",

		Listen: async <T>(
			Channel: string,

			Handler: (Event: { payload: T }) => void,
		) => {
			const ClientInstance = await GetClient();

			const Subscription = ClientInstance.Watch(
				Channel,

				(Event) => Handler({ payload: Event.Payload as T }),
			);

			return () => Subscription.dispose();
		},
	};
}
