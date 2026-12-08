/**
 * Bootstrap for the Electron workbench (A3).
 * Zero console.* output. Results captured via performance.mark().
 *
 * The Wind Effect-TS bootstrap this file used to run was retired with Wind's
 * service migration, so what remains is Sky's own startup: the extension
 * change subscriber and the Mist WebSocket.
 *
 * Atom N2: when `Render` is false at build time, startup is replaced with a
 * single performance-mark so the workbench loads the native VS Code stack with
 * no service layer on top. Vite inlines `import.meta.env.Render` at build
 * time, so tree-shaking removes the rest from production.
 */

if (import.meta.env["Render"] === "false") {
	performance.mark("land:bootstrap:skipped-wind-disabled");
} else {
	try {
		performance.mark("land:bootstrap:start");

		performance.mark("land:bootstrap:done");

		performance.measure(
			"land:bootstrap",

			"land:bootstrap:start",

			"land:bootstrap:done",
		);

		// Wave 7: subscribe to Mountain's extension install/uninstall events
		// so the sidebar refreshes live after a VSIX install (K2/K3) - no
		// workbench reload required. Fire-and-forget; the subscriber logs
		// its own performance.mark on start / error / skipped states.
		const { default: StartExtensionSubscriber } =
			await import("./Extension/Change/Subscriber.js");

		void StartExtensionSubscriber();

		// B7-S6: Initialize Mist WebSocket for direct Sky<->Cocoon path.
		void (async () => {
			try {
				const { invoke } = await import("@tauri-apps/api/core");

				const WsCfg = await invoke<{ port: number; secret: string }>(
					"MountainIPCInvoke",

					{ method: "nativeHost:getWebSocketConfig", params: [] },
				);

				if (WsCfg?.port && WsCfg.port > 0 && WsCfg.secret) {
					const { InitializeWebSocket } =
						await import("@codeeditorland/wind/Target/Service/TauriMainProcessService");

					InitializeWebSocket(WsCfg.port, WsCfg.secret);
				}
			} catch {}
		})();
	} catch {
		performance.mark("land:bootstrap:error");
	}
}

export default {};
