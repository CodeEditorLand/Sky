/**
 * # Sky/Source/Workbench/Bundled/Electron/Entry.ts: Rollup graph root for the bundled Electron workbench.
 *
 * ## Contract
 *
 * - A Rollup input when the `Pack` env list names `electron` (`astro.config.ts`); Rollup follows the static import of `@codeeditorland/rest/Target/Microsoft/VSCode/out/vs/code/electron-browser/workbench/workbench.js` and bundles its transitive `.js`/`.css` through Vite.
 * - Sets `_VSCODE_FILE_ROOT` to `${window.location.origin}/Static/Application/` and `_VSCODE_PRODUCT_JSON` to `{}` only when unset (`??=`).
 * - Marks `land:bundled:electron:start`, awaits the workbench import, marks `land:bundled:electron:imported` and measures `land:bundled:electron:import`.
 * - When not `Release`: imports `RunCommandCatalogSmokeTest` and calls it after one macrotask; under `Disable` it imports and calls `AutoDiagnoseInput` instead.
 * - When not `LandDisabled`: runs `Install` immediately if `__CEL_SERVICES__` is already defined, else once on `cel:services-ready`; `Install` invokes `MountainIPCInvoke` with `Channel.NativeHostGetWebSocketConfig` and calls `InitializeWebSocket(port, secret)` when `port > 0` and `secret` are present.
 * - `Disable` is true when `import.meta.env.Disable` is `"true"`, `true` or `"1"`, or `localStorage.getItem("Disable")` is `"1"` or `"true"`; `Release` is true only when `import.meta.env.PROD === true`.
 * - Default-exports `{}`.
 *
 * ## Limits
 *
 * - Does not set `__name`; the build's transform injects the `__name` shim, WKWebView polyfills and Blob URL rewrite into the workbench file.
 * - Does not await the smoke test, the auto-diagnose probe or the Mist WebSocket setup; each result is discarded.
 * - Does not catch an import failure of the workbench: a rejected import fails the module.
 * - Does not retry `Install` if `cel:services-ready` fired before this module attached and `__CEL_SERVICES__` is still unset.
 * - Leaves `_VSCODE_FILE_ROOT` untouched when the global is already set.
 *
 * Because: `workbench.js`'s `load()` sets the loader globals, NLS and configuration before importing `workbench.desktop.main.js`, so pre-importing `desktop.main.js` made it evaluate before the Electron service registrations were live.
 */

import { TelemetryEvents } from "@codeeditorland/common/Generated/TelemetrySchema/Constants.js";

import {
	ScheduleTimeout,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";

import ResolveHost from "../../../Function/Sky/Bridge/Function/ResolveHost.js";

import { ReadCelService } from "../../../Function/Sky/Bridge/Services.Registry.js";

// The `__name` shim, WKWebView polyfills (requestIdleCallback, cancelIdleCallback,
// queryLocalFonts) and Blob worker URL rewrite now come from Rest's
// `Rewrite::Payload` (`Payload/WebViewPolyfills.ts`), prepended to
// `vs/code/electron-browser/workbench/workbench.js` at compile time. This Entry
// only sets the VS Code loader globals before kicking off the workbench import.
//
// `_VSCODE_FILE_ROOT` is the base URL the workbench bootstrap uses to
// resolve runtime `await import(computedURL)` chains - e.g.
// `vs/workbench/workbench.desktop.main.js`. Vite/Rollup cannot follow
// computed-string dynamic imports, so those land at runtime regardless
// of the bundled chunk. Pin to `/Static/Application/` (Sky's existing
// pipeline still produces this tree even in bundled profiles) so
// runtime resolutions hit real files instead of `_astro/vs/...` 404s.
(globalThis as never as { _VSCODE_FILE_ROOT?: string })._VSCODE_FILE_ROOT ??=
	`${window.location.origin}/Static/Application/`;

(
	globalThis as never as { _VSCODE_PRODUCT_JSON?: object }
)._VSCODE_PRODUCT_JSON ??= {};

performance.mark(TelemetryEvents.MarkBundledElectronStart);

// Just load `workbench.js` - its `load()` function (rewritten by the build's
// transform pass) does the dynamic import of
// `workbench.desktop.main.js` itself, AFTER setting up
// `_VSCODE_FILE_ROOT`, NLS, and the resolved configuration. The
// transform rewrites the runtime-computed-URL import to a literal-
// string `await import("../../../workbench/workbench.desktop.main.js")`
// so Vite/Rollup can statically follow it and bundle the entire
// desktop graph into a separate chunk that loads on demand.
//
// We previously pre-imported desktop.main.js here, which broke
// initialisation order: desktop.main.js evaluates immediately when
// its chunk loads, but the Electron-side service registrations (Disk
// FileSystemProvider, NativeHostService, etc.) only fire when
// `isElectron` returns true, which depends on the process polyfill
// being live and the workbench config being attached - both done by
// workbench.js's `load()` chain. Pre-importing meant desktop.main.js
// evaluated before that setup, mode-detected as "web", skipped every
// Electron registration, and surfaced as ENOPRO file-system errors.
await import("@codeeditorland/rest/Target/Microsoft/VSCode/out/vs/code/electron-browser/workbench/workbench.js");

performance.mark(TelemetryEvents.MarkBundledElectronImported);

performance.measure(
	TelemetryEvents.MarkBundledElectronImport,

	TelemetryEvents.MarkBundledElectronStart,

	TelemetryEvents.MarkBundledElectronImported,
);

// Boot-time smoke harness. Walks Wind's generated `CommandCatalog` and
// asserts each command id is known to the workbench's command service. The
// harness checks its own opt-in gates (`?Smoke=1`, `localStorage.Smoke`, or
// build-time `Smoke=1`) and returns before loading the catalog when none is
// set; this module only decides whether the instrument may be imported at
// all (see `Release` and `LandDisabled` below).
//
// The smoke run is fired *after* the workbench import settles so
// `__CEL_WORKBENCH__` and `__CEL_SERVICES__` are populated by the accessor
// before the harness probes them.
// We wait one macrotask (`setTimeout(_, 0)`) for any synchronous
// post-import service registration to finish.
// Master "disable Land customisations" gate. When `Disable=true` is
// set at build or runtime, the smoke-test harness import is skipped
// entirely so the workbench loads without ANY Land probe attaching to
// it. Useful for bisecting input regressions: `Disable=true` proves
// whether typing breakage is upstream / Tauri / WKWebView (still
// broken under Disable) or in our customisations (works under Disable).

/** True when the `Disable` build flag or `localStorage.Disable` asks for a probe-free workbench. */
const LandDisabled = (() => {
	try {
		// Static dotted read so Vite's `import.meta.env.Disable` define folds.
		if (typeof import.meta.env === "object") {
			const Flag = import.meta.env.Disable;

			if (Flag === "true" || Flag === true || Flag === "1") return true;
		}
	} catch {
		/* no-op */
	}

	try {
		if (typeof localStorage !== "undefined") {
			const Stored = localStorage.getItem("Disable");

			if (Stored === "1" || Stored === "true") return true;
		}
	} catch {
		/* no-op */
	}

	return false;
})();

// Mist WebSocket start-up after `__CEL_SERVICES__` is populated by the
// accessor transform (which dispatches `cel:services-ready`
// once the workbench DI container is up). The Wind `__CEL_WIND__` bridge this
// used to install was retired with Wind's service migration. Skipped under
// `Disable=true` so the bisect mode keeps the workbench probe-free.
if (!LandDisabled) {

	/** Start the Mist WebSocket once the workbench services are up; invoked at most once. */
	const Install = () => {
		void (async () => {
			// Initialize the Mist WebSocket for the direct Sky <-> Cocoon path.
			void (async () => {
				try {
					const Host = ResolveHost();

					if (!Host) return;

					const { default: Channel } =
						await import("@codeeditorland/wind/Target/IPC/Channel.js");

					const WSCfg = await Host.Invoke<{
						port: number;

						secret: string;
					}>("MountainIPCInvoke", {
						method: Channel.NativeHostGetWebSocketConfig,

						params: [],
					});

					if (WSCfg?.port && WSCfg.port > 0 && WSCfg.secret) {
						const { InitializeWebSocket } =
							await import("@codeeditorland/wind/Target/Service/TauriMainProcessService");

						InitializeWebSocket(WSCfg.port, WSCfg.secret);
					}
				} catch {}
			})();
		})();
	};

	// `cel:services-ready` is dispatched once, by the accessor transform, after
	// `__CEL_SERVICES__` is populated. This module may reach this point after
	// that dispatch - the workbench import above is awaited - so a listener
	// alone can miss the event and Mist would never initialise. The populated
	// global is the persistent readiness test; the event is only the wake-up.
	if (ReadCelService() !== undefined) Install();

	else window.addEventListener("cel:services-ready", Install, { once: true });
}

// Observation gate. The command-catalogue smoke test and the auto-diagnose
// probe are instruments, not product behaviour: a Release must not import
// them, and Vite substitutes `import.meta.env.PROD` at build time so both
// dynamic imports disappear from the bundle.
//
// The test is written as "positively known to be Release" rather than
// "not known to be development": if this module is ever bundled by something
// that does not define `import.meta.env`, the instruments keep running as they
// do today instead of being silently lost in every build.
/** True only when `import.meta.env.PROD === true`; a missing env keeps the instruments enabled. */
const Release = (() => {
	try {
		return (
			typeof import.meta.env === "object" && import.meta.env.PROD === true
		);
	} catch {
		return false;
	}
})();

if (Release) {

	// Nothing: no smoke harness, no auto-diagnose probe.
} else if (!LandDisabled) {

	void (async () => {
		const { default: RunCommandCatalogSmokeTest } =
			await import("../../../Function/SmokeTest/Run/Command/Catalog/Smoke/Test.js");

		await new Promise<void>((Resolve) => {
			ScheduleTimeout(SystemClock, () => Resolve(), 0);
		});

		await RunCommandCatalogSmokeTest();
	})();
} else {

	// Under `Disable=true` we skip the smoke harness but install the
	// hands-off auto-diagnose probe instead. It logs to console which
	// editor instance has focus, classifies it (chat input / file
	// editor / search / settings), and tells the user whether typing
	// SHOULD work in that target. Saves a round-trip of pasting probe
	// scripts into DevTools every time something feels off.
	void (async () => {
		const { default: AutoDiagnoseInput } =
			await import("../../../Function/SmokeTest/Auto/Diagnose/Input.js");

		AutoDiagnoseInput();
	})();
}

export default {};
