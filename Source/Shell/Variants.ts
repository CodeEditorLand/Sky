/**
 * # Sky/Source/Shell/Variants.ts: shell variant facade over `RouteShell`
 *
 * @module Sky/Shell/Variants
 *
 * ## Contract
 *
 * - Re-exports `Variants`, `Variant`, `Active`, `PagesFor`, `ShellTable`,
 *   `ShellForRoute`, `Canonical`, `WorkbenchTypeOf`, `EmbedderOf`,
 *   `BundledVariantFor`, `BundleOn`, `PackList` from `RouteShell` so existing
 *   imports (`pages/[...Variant].astro`) keep working while the names and the
 *   selection come from Wind's single Route manifest.
 * - `MUST` stay free of environment reads; `RouteShell` is the only env reader.
 *
 * ## Limits
 *
 * - Does not define its own variant list or env parsing.
 */
export {
	Active,
	BundledPages,
	BundledVariantFor,
	BundleOn,
	Canonical,
	EmbedderOf,
	LegacyEnvMapping,
	PackForRoute,
	PackList,
	PagesFor,
	RestBundleOn,
	RouteOfShell,
	ShellForRoute,
	ShellTable,
	Variants,
	WorkbenchTypeOf,
} from "./RouteShell.js";

export type {
	Embedder,
	PackName,
	ShellRow,
	Variant,
	WorkbenchType,
} from "./RouteShell.js";
