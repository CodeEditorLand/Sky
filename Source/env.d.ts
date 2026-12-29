/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

// Global window properties for the application
declare global {
	/** Rest workbench file root (manifest runtime root in manifest mode). */
	var _VSCODE_FILE_ROOT: string | undefined;

	/**
	 * Rest builtin-extension root (`<origin>/Static` in the bundled shell):
	 * the directory holding `extensions.manifest.json` and `extensions/`.
	 */
	var __LAND_BUILTIN_EXTENSIONS_ROOT__: string | undefined;

	/** Rest workbench product descriptor injected into the page. */
	var _VSCODE_PRODUCT_JSON: Record<string, unknown> | undefined;

	/** Electron workbench relative-import switch. */
	var _VSCODE_USE_RELATIVE_IMPORTS: boolean | undefined;

	/** Manifest runtime base (`/RestBundle/<variant>/` in bundled mode). */
	const __LAND_REST_BUNDLE_BASE__: string;

	/** Manifest entry chunk path relative to the runtime base. */
	const __LAND_REST_BUNDLE_ENTRY__: string;

	/** Manifest `_VSCODE_FILE_ROOT` value. */
	const __LAND_REST_BUNDLE_FILE_ROOT__: string;

	/** Manifest workbench variant (`electron`, `browser`, `sessions`, `workbench`). */
	const __LAND_REST_BUNDLE_VARIANT__: string;

	/** Telemetry hook installed by Rest's `Rewrite::Payload` (`Polyfill/Telemetry.ts`). */
	var __LAND_POLYFILL_TELEMETRY__:
		| { On: (Name: string, ...Args: unknown[]) => void }
		| undefined;

	/**
	 * Build-baked Wind defines read through `import.meta.env` (single source of
	 * truth: `Element/Wind/Source/Configuration/Defines.ts`, generated from
	 * Common's `Build::Define::Table`). Vite substitutes each member with a
	 * string literal at build time; they stay optional because unbundled test
	 * harnesses may omit them and the readers fall back on `??`.
	 */
	interface ImportMetaEnv {
		readonly Capture?: string;

		readonly Disable?: string | boolean;

		readonly DisableUIFixes?: string | boolean;

		readonly Emit?: string;

		readonly Pipe?: string;

		readonly Render?: string;

		readonly Smoke?: string | boolean;

		readonly Trace?: string;
	}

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
