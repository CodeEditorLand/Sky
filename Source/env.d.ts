/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

// Global window properties for the application
declare global {

	/** Telemetry hook installed by Rest's `Rewrite::Payload` (`Polyfill/Telemetry.ts`). */
	var __LAND_POLYFILL_TELEMETRY__:
		{ On: (Name: string, ...Args: unknown[]) => void } | undefined;

	/** Tauri 2.x bridge surface (`core.invoke`, events, shell, dialog, clipboard). */
	interface TauriWindow {
		core?: {
			invoke?: (
				Command: string,

				Args?: Record<string, unknown>,
			) => Promise<unknown>;
		};

		invoke?: (
			Command: string,

			Args?: Record<string, unknown>,
		) => Promise<unknown>;

		event?: {
			listen: (
				Event: string,

				Callback: (Payload: { payload: unknown }) => void,
			) => Promise<() => void>;
		};

		shell?: { open?: (URL: string) => Promise<unknown> };

		dialog?: {
			open?: (Options?: unknown) => Promise<unknown>;

			save?: (Options?: unknown) => Promise<unknown>;

			message?: (Message: string) => unknown;
		};

		clipboard?: {
			writeText?: (Text: string) => Promise<void> | void;

			readText?: () => Promise<string>;
		};

		window?: {
			appWindow?: { theme?: "system" | "light" | "dark" };
		};
	}

	interface Window {
		// Tauri 2.x bridge globals
		__TAURI__?: TauriWindow;

		TAURI?: TauriWindow;

		__TAURI_ISOLATION_HOOK__: (payload: any) => any;

		NLS_LOADED?: boolean;

		// Wind preload globals
		preloadGlobals?: {
			ipcRenderer: any;

			process: any;

			configuration: any;
		};

		__WIND_PRELOAD_READY__?: boolean;

		// VSCode Electron API polyfills (window.vscode)
		vscode?: {
			process: any;

			ipcRenderer: {
				send: (channel: string, ...args: any[]) => void;

				invoke: (channel: string, ...args: any[]) => Promise<any>;

				on: (
					channel: string,

					listener: (...args: any[]) => void,
				) => any;

				once: (
					channel: string,

					listener: (...args: any[]) => void,
				) => any;

				removeListener: (
					channel: string,

					listener: (...args: any[]) => void,
				) => void;
			};

			context: {
				configuration: () => any;

				resolveConfiguration: () => Promise<any>;
			};

			webFrame: {
				setZoomLevel: (level: number) => void;
			};

			webUtils: {
				getPathForFile: (file: File) => string;
			};

			ipcMessagePort: {
				acquire: () => any;
			};
		};

		// Monaco Editor
		monaco?: any;

		// VSCode workbench
		workbench?: any;
	}
}

export {};
