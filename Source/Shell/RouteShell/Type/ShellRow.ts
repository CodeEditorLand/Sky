/**
 * # Sky/Source/Shell/RouteShell/Type/ShellRow.ts: one Sky shell row mapped onto Wind's Route manifest.
 *
 * @module Shell/RouteShell/Type/ShellRow
 */

import type { RouteCatalog } from "@codeeditorland/wind/Target/Configuration/RouteCatalog.js";

import type PackName from "./PackName.js";

import type Variant from "./Variant.js";

/** One Sky shell row mapped onto Wind's Route manifest. */
export default interface ShellRow {
	readonly Variant: Variant;

	/** Route URL the shell page is served at. */
	readonly Page: string;

	/** Representative Wind route id (`R1`..`R43`). */
	readonly RouteID: string;

	/** Every Wind route id this shell serves. */
	readonly Routes: readonly string[];

	/** Wind catalog shape of `RouteID` (single manifest, never copied). */
	readonly Shape: (typeof RouteCatalog)[string]["Body"]["Shape"];

	/** Whether the page is a bundled route (emitted only with `Boot=true` and its pack). */
	readonly Boot: boolean;

	/** Pack name for bundled pages (`Pack` env). */
	readonly PackName?: PackName;
}
