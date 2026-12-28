/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallTunnelForwarding.ts: mirrors Mountain's extension tunnel provider onto the workbench tunnel service.
 *
 * @module Bridge/InstallTunnelForwarding
 *
 * ## Contract
 *
 * - `InstallTunnelForwarding({ GetServices, Invoke, Register }) -> Promise<void>`: listens on `sky://tunnel/provider-changed` (`{ active, features }`), the event Mountain's `MainThreadServices` effect emits from the ext-host `$setTunnelProvider(features, isResolver)` call. When `active === true`, installs an `ITunnelProvider` on the live workbench `ITunnelService` (`Services.TunnelService` / `Services.Tunnel`, resolved from `__CEL_SERVICES__`); when `active === false`, disposes that registration. A missing service is retried on the next `cel:services-ready` event.
 * - `forwardPort(tunnelOptions, tunnelCreationOptions)`: sends `cocoon:request` with method `tunnel.forwardPort` and payload `{ tunnelOptions, tunnelCreationOptions }` (Cocoon's `ExtHostTunnelService.$forwardPort` route, which drives the extension's `vscode.workspace.registerTunnelProvider` provider). The reply is the extHost tunnel DTO `{ remoteAddress, localAddress, public, privacy, protocol }`, a provider error string, or nothing. A string reply is returned unchanged (the workbench shows it as the forward error); a missing reply or missing remote/local address answers `undefined` (no tunnel, never a fabricated address). A valid DTO becomes the workbench `RemoteTunnel` shape `{ tunnelRemotePort, tunnelRemoteHost, localAddress, privacy, protocol, dispose }`.
 * - `dispose(silent)`: sends `cocoon:notify` with method `ExtHostTunnelService$closeTunnel` and payload `{ remote: { host, port }, silent }` so the extension-side tunnel object is released; a failed send is ignored because the workbench is already tearing the tunnel down.
 * - When `features` is present on the activation payload, forwards it to `ITunnelService.setTunnelFeatures(features)` so the Ports view reads the extension-declared privacy/elevation/protocol capabilities.
 * - `MUST` keep the provider absent while no extension tunnel provider is active: with no provider extension installed, `hasTunnelProvider` stays false and the workbench reports its normal "no tunnel provider" state instead of pretending a tunnel exists.
 * - `RegisterCleanup` (or `pagehide` outside the bridge) disposes the registration once.
 *
 * ## Limits
 *
 * - Land ships no tunnel service, CLI binary or GitHub credentials: the built-in `tunnel-forwarding` extension activates and registers its provider, but its first forward needs `code-tunnel-insiders`/`code-tunnel` plus a GitHub session and fails honestly when either is absent. The protocol path itself is real for any installed extension that registers a tunnel provider.
 * - A provider error string from the ext host is passed through as the workbench error; this bridge never retries or masks it.
 * - The provider handle is not routed through the renderer's upstream `MainThreadTunnelService` (its ext-host proxy is not connected in Land); Mountain owns the MainThread side and this installer only mirrors the resulting provider state.
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { OnServicesReady } from "./ServiceReadiness.js";

/** One `vscode.TunnelOptions`-shaped request. */
interface TunnelOptions {

	remoteAddress: { host: string; port: number };

	localAddressPort?: number;

	label?: string;

	public?: boolean;

	privacy?: string;

	protocol?: string;
}

/** One `vscode.TunnelCreationOptions`-shaped request. */
interface TunnelCreationOptions {

	elevationRequired?: boolean;
}

/** The `RemoteTunnel` shape the workbench `ITunnelService` consumes. */
interface WorkbenchRemoteTunnel {

	tunnelRemotePort: number;

	tunnelRemoteHost: string;

	localAddress: string;

	privacy: string;

	protocol: string;

	dispose(silent?: boolean): Promise<void>;
}

/** Unwraps a possible `{ value }` reverse-request envelope. */
const UnwrapReply = (Raw: any): any => {

	if (
		Raw &&
		typeof Raw === "object" &&
		!Array.isArray(Raw) &&
		"value" in Raw &&
		Object.keys(Raw).length === 1
	) {
		return (Raw as any).value;
	}

	return Raw;
};

/** Normalizes the extHost `localAddress` (string or `{ host, port }`) to one string. */
const LocalAddressOf = (Raw: any): string | undefined => {

	if (typeof Raw === "string" && Raw.length > 0) return Raw;

	if (Raw && typeof Raw === "object") {
		const Port = Number(Raw.port);

		if (Number.isFinite(Port) && Port > 0) {
			const Host =
				typeof Raw.host === "string" && Raw.host.length > 0
					? Raw.host
					: "127.0.0.1";

			return `${Host}:${Port}`;
		}
	}

	return undefined;
};

export default async (Dependencies: {
	GetServices: () => Record<string, unknown> | null;

	Invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

	Register?: (Channel: string, Handler: (Payload: any) => void) => unknown;

	RegisterCleanup?: (Cleanup: () => void) => void;
}): Promise<void> => {

	const { GetServices, Invoke, Register, RegisterCleanup } = Dependencies;

	/** The live `ITunnelService`, when the workbench has one. */
	const TunnelServiceOf = (): any =>
		(GetServices() as any)?.TunnelService ?? (GetServices() as any)?.Tunnel;

	let Registration: { dispose?: () => void } | undefined;

	/** Drops the provider registration once. */
	const DisposeProvider = (): void => {
		const Current = Registration;

		Registration = undefined;

		try {
			Current?.dispose?.();
		} catch {
			/* the tunnel service may already be torn down */
		}
	};

	/** Fire-and-forget Mountain IPC notification; failures are ignored. */
	const Notify = (Method: string, Payload: Record<string, unknown>): void => {
		try {
			void Invoke("MountainIPCInvoke", {
				method: Channel.CocoonNotify,
				params: [Method, Payload],
			}).catch(() => {});
		} catch {
			/* reverse bridge may be unavailable during teardown */
		}
	};

	const Provider = {
		/** Forwards one port request to the extension tunnel provider via Cocoon. */
		async forwardPort(
			TunnelOptions: TunnelOptions,

			TunnelCreationOptions?: TunnelCreationOptions,
		): Promise<WorkbenchRemoteTunnel | string | undefined> {
			let Reply: any;

			try {
				Reply = UnwrapReply(
					await Invoke("MountainIPCInvoke", {
						method: Channel.CocoonRequest,
						params: [
							"tunnel.forwardPort",
							{
								tunnelCreationOptions:
									TunnelCreationOptions ?? {},
								tunnelOptions: TunnelOptions,
							},
						],
					}),
				);
			} catch {
				return undefined;
			}

			// A provider error string is the extHost `$forwardPort` contract
			// for a rejected tunnel; pass it through instead of hiding it.
			// An empty string is the RPC's "no provider" answer, not an error.
			if (typeof Reply === "string") {
				return Reply.length > 0 ? Reply : undefined;
			}

			if (!Reply || typeof Reply !== "object") return undefined;

			const Remote = (Reply as any).remoteAddress;

			const RemoteHost =
				typeof Remote?.host === "string" && Remote.host.length > 0
					? Remote.host
					: undefined;

			const RemotePort = Number(Remote?.port);

			const Local = LocalAddressOf((Reply as any).localAddress);

			if (!RemoteHost || !Number.isFinite(RemotePort) || !Local) {
				return undefined;
			}

			const Privacy =
				typeof (Reply as any).privacy === "string" &&
				(Reply as any).privacy.length > 0
					? (Reply as any).privacy
					: (Reply as any).public === true
						? "public"
						: "private";

			const Protocol =
				typeof (Reply as any).protocol === "string" &&
				(Reply as any).protocol.length > 0
					? (Reply as any).protocol
					: TunnelOptions?.protocol === "https"
						? "https"
						: "http";

			return {
				dispose: async (Silent?: boolean) => {
					Notify("ExtHostTunnelService$closeTunnel", {
						remote: { host: RemoteHost, port: RemotePort },
						silent: Silent === true,
					});
				},

				localAddress: Local,

				privacy: Privacy,

				protocol: Protocol,

				tunnelRemoteHost: RemoteHost,

				tunnelRemotePort: RemotePort,
			};
		},
	};

	/** Installs the provider on the live workbench tunnel service. */
	const InstallProvider = (Features?: any): boolean => {
		if (Registration) return true;

		const TunnelService = TunnelServiceOf();

		if (typeof TunnelService?.setTunnelProvider !== "function") {
			return false;
		}

		try {
			Registration = TunnelService.setTunnelProvider(Provider);

			if (
				Features &&
				typeof Features === "object" &&
				typeof TunnelService.setTunnelFeatures === "function"
			) {
				TunnelService.setTunnelFeatures(Features);
			}

			return true;
		} catch {
			Registration = undefined;

			return false;
		}
	};

	let PendingFeatures: any;

	let Pending = false;

	/** Applies the latest provider state from Mountain. */
	const ApplyState = (Payload: any): void => {
		if (Payload?.active === true) {
			Pending = true;

			PendingFeatures = Payload?.features;

			if (InstallProvider(PendingFeatures)) Pending = false;
		} else {
			Pending = false;

			PendingFeatures = undefined;

			DisposeProvider();
		}
	};

	if (typeof Register === "function") {
		await Register(SkyEvent.TunnelProviderChanged, ApplyState);
	}

	// A provider registered before the bridge listener attached is recovered
	// on the next readiness event (the workbench re-emits services-ready on
	// reload and late service exposure).
	OnServicesReady(
		() => {
			if (Pending) {
				if (InstallProvider(PendingFeatures)) Pending = false;
			}
		},

		{ Once: false },
	);

	const Cleanup = (): void => {
		Pending = false;

		DisposeProvider();
	};

	if (typeof RegisterCleanup === "function") {
		RegisterCleanup(Cleanup);
	} else if (typeof window !== "undefined") {
		window.addEventListener("pagehide", Cleanup, { once: true });
	}
};
