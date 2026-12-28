/**
 * # Sky/Source/Workbench/Electron/Bootstrap.ts: startup bootstrap for the Electron workbench.
 *
 * ## Contract
 *
 * - When `import.meta.env.Render === "false"`, marks `land:bootstrap:skipped-wind-disabled` and does nothing else.
 * - Otherwise marks `land:bootstrap:start` and `land:bootstrap:done` and measures `land:bootstrap`.
 * - Fires a detached async IIFE that invokes `MountainIPCInvoke` with `Channel.NativeHostGetWebSocketConfig` through the bridge-installed `__LAND_HOST__` seam and, when `port > 0` and `secret` are returned, calls `InitializeWebSocket(port, secret)`.
 * - `MUST NOT` write to `console.*`; failures mark `land:bootstrap:error` (outer `catch`) or are swallowed (IIFE `catch`).
 * - Default-exports `{}`.
 *
 * ## Limits
 *
 * - Does not await the Mist WebSocket handshake; the IIFE result is discarded.
 * - Does not install any Wind or Effect-TS service layer, and registers no extension-change subscriber.
 * - `import.meta.env.Render` is compared only against the string `"false"`; any other value runs the full path.
 *
 * Because: Vite inlines `import.meta.env.Render` at build time, so the skipped branch tree-shakes the startup code out of production builds.
 */

import { TelemetryEvents } from "@codeeditorland/common/Generated/TelemetrySchema.js";

if (import.meta.env.Render === "false") {

	performance.mark(TelemetryEvents.MarkBootstrapSkippedWindDisabled);
} else {

	try {
		performance.mark(TelemetryEvents.MarkBootstrapStart);

		performance.mark(TelemetryEvents.MarkBootstrapDone);

		performance.measure(
			TelemetryEvents.MarkBootstrap,

			TelemetryEvents.MarkBootstrapStart,

			TelemetryEvents.MarkBootstrapDone,
		);

		// Initialize the Mist WebSocket for the direct Sky <-> Cocoon path.
		void (async () => {
			try {
				const Host = (
					globalThis as unknown as {
						__LAND_HOST__?: {
							Invoke?: <T>(
								Command: string,

								Args?: Record<string, unknown>,
							) => Promise<T>;
						};
					}
				).__LAND_HOST__;

				if (!Host || typeof Host.Invoke !== "function") return;

				const { default: Channel } =
					await import("@codeeditorland/wind/Target/IPC/Channel.js");

				const WSCfg = await Host.Invoke<{
					port: number;

					secret: string;
				}>(
					"MountainIPCInvoke",

					{
						method: Channel.NativeHostGetWebSocketConfig,

						params: [],
					},
				);

				if (WSCfg?.port && WSCfg.port > 0 && WSCfg.secret) {
					const { InitializeWebSocket } =
						await import("@codeeditorland/wind/Target/Service/TauriMainProcessService");

					InitializeWebSocket(WSCfg.port, WSCfg.secret);
				}
			} catch {}
		})();
	} catch {
		performance.mark(TelemetryEvents.MarkBootstrapError);
	}
}

export default {};
