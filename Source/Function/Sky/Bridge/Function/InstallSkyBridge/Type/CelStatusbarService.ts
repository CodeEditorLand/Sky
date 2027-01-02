/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/CelStatusbarService.ts: subset of `IStatusbarService` the bridge writes to; stock workbench renders the bar.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/CelStatusbarService
 */

import type CelStatusbarEntryAccessor from "./CelStatusbarEntryAccessor.js";

// Status bar bridge (delegated - stock workbench renders the bar)
// Stock VS Code's workbench owns the `.statusbar` DOM and its
// `StatusbarService` renders the native items (language mode, line/col,
// encoding, EOL, etc.). No DOM fallback bar is created here: a
// `position:fixed; bottom:0; z-index:9999` bar overlaid the native one and
// hid the default VS Code status bar. Extension-contributed items are
// wired through `IStatusbarService` by `Bridge/InstallStatusbar.ts`.

/** The subset of `IStatusbarService` the bridge writes to. */
export default interface CelStatusbarService {
	/** Add an entry under `<id>` and return its accessor. */
	addEntry(
		entry: unknown,

		id: string,

		alignment: number,

		priority?: number,
	): CelStatusbarEntryAccessor;
}
