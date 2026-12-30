/**
 * # Sky/Source/Function/Sky/Bridge.ts: thin router over the Sky bridge leaves.
 *
 * @module Function/SkyBridge
 *
 * ## Contract
 *
 * - `InstallSkyBridge() -> Promise<void>` (from
 *   `Bridge/Function/InstallSkyBridge.ts`): installs every `sky://*` listener
 *   once and resolves when the install (including the replay drain) finishes;
 *   concurrent calls share one in-flight promise.
 * - `RendererBridge` (`TauriBridge` default, `gRPCBridge` for
 *   `Transport=VinegRPC|VinegRPCWeb`, `BrowserBridge` for a browser route
 *   without Tauri/gRPC) is selected at route time by `SelectRendererBridge`
 *   from Wind's `SelectTransport(WindRoute)`: the Tauri bridge wraps the host
 *   `invoke`/`listen` unchanged, the gRPC bridge maps `MountainIPCInvoke` to
 *   `RendererService.Call` (or the `OpenStream` session) and `Listen` to
 *   `RendererService.Watch`, and the browser bridge uses the
 *   `__LAND_BROWSER_HOST__` hook, a Tauri webview's event listener or DOM
 *   events. `Register` listens through `Renderer.Listen`.
 * - `InstallHost()` (from `Bridge/Function/InstallHost.ts`) installs the
 *   selected host once before workbench boot as `globalThis.__LAND_HOST__`
 *   (the bridge object) with `globalThis.__LAND_HOST_INVOKE__` set to its
 *   `Invoke` port; `InstallHostAtLoad` runs it at module evaluation.
 *   `ResolveHost()` reads the installed host.
 * - `CreategRPCBridge` (from `Bridge/Function/CreategRPCBridge.ts`) reads the
 *   renderer endpoint/token/shell injected by Mountain's `WindowBuild`
 *   (`window.__LAND_GRPC_ENDPOINT__`, `window.__LAND_GRPC_TOKEN__`,
 *   `window.__LAND_GRPC_SHELL__`), a host object
 *   (`__LAND_HOST__.gRPCEndpoint`/`gRPCToken`) or Wind's route and passes them
 *   to `CreategRPCChannelClient({ Endpoint, Token, Shell })`; Wind's channel
 *   client owns the process-environment fallback for options left unset. The
 *   token is never read from the page URL.
 * - `invoke` inside `InstallSkyBridge` is `CorrelateInvoke(Renderer.Invoke)`:
 *   every Mountain call carries a correlation id.
 * - `NormalizeBridgeError` projects a failed bridge call (Wind's
 *   `RendererRPCError`, a typed or raw coverage-gap rejection, or a plain
 *   error) into a serializable `{ name, message, code?, detail?, method?,
 *   data?, coverage? }` outcome for DOM relays and workbench callbacks.
 *
 * ## Limits
 *
 * - Event URIs come from Wind's `SkyEvent` table, the TypeScript mirror of Mountain's `SkyEvent` enum; channel-to-handler coverage lives in the sub-installers under `Bridge/`.
 * - Consumer-presence tracking and the services probe are diagnostics-only: they load at idle time and are skipped in a production build (`import.meta.env.PROD`).
 * - An exception thrown by a registered handler is reported to Mountain and swallowed; it does not reach the Tauri listener loop.
 * - `IOutputChannelRegistry` and `IDecorationsService` are exposed by `Rest`'s `CELExposeAccessor` as `OutputChannelRegistry` and `Decorations`/`DecorationsService`; the registry path is live when those keys appear in `__CEL_SERVICES__` and stays dormant on a host that omits them.
 */

import "./Bridge/Function/InstallHostAtLoad.js";

export type { gRPCRendererClient, RendererBridge } from "./Bridge/Interface.js";

export type {
	RendererBridgeInvoke,
	RendererBridgeListen,
} from "./Bridge/Type.js";

export {
	default as NormalizeBridgeError,
	IsStructuredBridgeError,
	type StructuredBridgeError,
	type StructuredCoverageReport,
} from "./Bridge/StructuredError.js";

export {
	Host_Global,
	Host_Invoke_Global,
	Renderer,
	SecretStorageProviderGlobal,
} from "./Bridge/Value.js";

export {
	CreateBrowserBridge,
	CreategRPCBridge,
	CreateTauriBridge,
	InstallHost,
	InstallSecretStorageProvider,
	InstallSkyBridge,
	ResolveHost,
	SelectBakedRendererBridge,
	SelectRendererBridge,
} from "./Bridge/Function.js";

export { default } from "./Bridge/Function/InstallSkyBridge.js";
