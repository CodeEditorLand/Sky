/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallHost.ts: installs the route-selected host seam before boot.
 *
 * @module Bridge/Function/InstallHost
 */

import type RendererBridge from "../Interface/RendererBridge.js";

import InstallSecretStorageProvider from "./InstallSecretStorageProvider.js";

import Host_Global from "../Value/HostGlobal.js";

import Host_Invoke_Global from "../Value/HostInvokeGlobal.js";

import Renderer from "../Value/Renderer.js";

/**
 * Install `Bridge` (the route-selected `Renderer` by default) as the one host
 * seam before the workbench boots: `globalThis.__LAND_HOST__` is the host
 * object and `globalThis.__LAND_HOST_INVOKE__` is its `Invoke` port. The gRPC
 * endpoint/token/shell globals are copied onto the host when present.
 *
 * Also installs `globalThis.__LAND_SECRET_STORAGE_PROVIDER__` through
 * `InstallSecretStorageProvider(Host)` so the browser workbench construction
 * option receives the native keyring-backed `ISecretStorageProvider` instead
 * of `LocalStorageSecretStorageProvider`.
 */
export default function InstallHost(
	Bridge: RendererBridge = Renderer,
): RendererBridge {
	const Root = globalThis as any;

	const Host: RendererBridge = {
		...Bridge,

		...(Bridge.gRPCEndpoint === undefined &&
		typeof Root.__LAND_GRPC_ENDPOINT__ === "string"
			? { gRPCEndpoint: Root.__LAND_GRPC_ENDPOINT__ }
			: {}),

		...(Bridge.gRPCToken === undefined &&
		typeof Root.__LAND_GRPC_TOKEN__ === "string"
			? { gRPCToken: Root.__LAND_GRPC_TOKEN__ }
			: {}),

		...(Bridge.gRPCShell === undefined &&
		typeof Root.__LAND_GRPC_SHELL__ === "string"
			? { gRPCShell: Root.__LAND_GRPC_SHELL__ }
			: {}),
	};

	Root[Host_Global] = Host;

	Root[Host_Invoke_Global] = Host.Invoke;

	InstallSecretStorageProvider(Host);

	return Host;
}
