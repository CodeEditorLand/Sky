/**
 * # Sky/Source/Shell/Variants.ts: shell variant facade over `RouteShell`
 *
 * @module Sky/Shell/Variants
 *
 * ## Contract
 *
 * - Re-exports `Variants`, `Variant`, `Active`, `PagesFor`, `ShellTable`,
 *   `ShellForRoute`, `Canonical`, `WorkbenchTypeOf`, `EmbedderOf`,
 *   `BundledVariantFor`, `BundleOn`, `PackList` from the `RouteShell` category
 *   routers so existing imports (`pages/[...Variant].astro`) keep working
 *   while the names and the selection come from Wind's single Route manifest.
 * - `MUST` stay free of environment reads; the `RouteShell/Selection` leaves
 *   are the only env readers.
 *
 * ## Limits
 *
 * - Does not define its own variant list or env parsing.
 */
export {
	BundledPages,
	LegacyEnvMapping,
	ShellTable,
	Variants,
} from "./RouteShell/Value.js";

export {
	Active,
	BundleOn,
	Canonical,
	PackList,
	PagesFor,
	RestBundleOn,
} from "./RouteShell/Selection.js";

export {
	BundledVariantFor,
	EmbedderOf,
	PackForRoute,
	RouteOfShell,
	ShellForRoute,
	WorkbenchTypeOf,
} from "./RouteShell/Derive.js";

export type {
	Embedder,
	PackName,
	ShellRow,
	Variant,
	WorkbenchType,
} from "./RouteShell/Type.js";
