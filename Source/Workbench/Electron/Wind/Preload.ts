/**
 * # Sky/Source/Workbench/Electron/Wind/Preload.ts: Wind preload installation for the Electron workbench.
 *
 * ## Contract
 *
 * - Marks `land:preload:start` at module load, then default-exports `Ready`, a promise that runs `Install()`, marks `land:preload:done` and measures `land:preload`.
 * - `Ready` resolves after a failed `Install()`: the rejection is caught, `land:preload:error` is marked, and the promise still fulfils.
 * - `MUST NOT` use top-level `await`; the caller awaits `Ready` instead.
 * - `MUST NOT` write to `console.*`.
 *
 * ## Limits
 *
 * - Does not report an install failure to the caller; `Ready` never rejects, so the caller cannot tell success from failure.
 * - Installs nothing until `Ready` is awaited; importing the module alone only marks `land:preload:start`.
 *
 * Because: the bundler emits a module with top-level `await` as a zero-byte chunk, which skipped `Install()` and left `window.vscode` undefined so the workbench never mounted.
 */

import { TelemetryEvents } from "@codeeditorland/common/Generated/TelemetrySchema/Constants.js";

import Install from "@codeeditorland/wind/Target/Function/Install/Function/Install";

performance.mark(TelemetryEvents.MarkPreloadStart);

/** Resolves after `Install()` settles; a failed install marks `land:preload:error` instead of rejecting. */
const Ready: Promise<void> = Promise.resolve()
	.then(() => Install())
	.then(() => {
		performance.mark(TelemetryEvents.MarkPreloadDone);

		performance.measure(
			TelemetryEvents.MarkPreload,

			TelemetryEvents.MarkPreloadStart,

			TelemetryEvents.MarkPreloadDone,
		);
	})
	.catch(() => {
		performance.mark(TelemetryEvents.MarkPreloadError);
	});

/** Default export: `Ready`, so a default import can be awaited directly. */
export default Ready;
