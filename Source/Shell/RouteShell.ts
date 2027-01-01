/**
 * # Sky/Source/Shell/RouteShell.ts: thin router over the Sky shell/page mapping onto Wind's single Route manifest.
 *
 * @module Sky/Shell/RouteShell
 *
 * ## Contract
 *
 * - `ShellTable` (from `RouteShell/Value/ShellTable.ts`) maps every existing
 *   Sky shell variant (`Browser`, `BrowserProxy`, `Electron`, `Mountain`,
 *   `Node`, `Bundled/Browser`, `Bundled/Electron`, `Bundled/Sessions`,
 *   `Bundled/Workbench`, `Mountain/WebviewHost`) to one canonical
 *   `Container<RouteRowKind>` row (`RouteShell:<Variant>`): `Body.Variant`,
 *   `Body.Page`, representative Wind `Body.RouteID` plus every `Body.Routes` id
 *   the shell serves, and `Body.Boot`/`Body.PackName` for bundled pages; its
 *   `ShellRow.Shape` is decoded from Wind's `RouteCatalog[RouteID].Body.Shape`
 *   (`RouteShell/Internal/Row.ts` - never copied) and `Desktop` is the embedder.
 * - `Variants`/`Variant` (from `RouteShell/Value/Variants.ts` and
 *   `RouteShell/Type/Variant.ts`) keep the shell variant names in the original
 *   order; `Active(Env?)` (from `RouteShell/Selection/Active.ts`) resolves the
 *   shell from `Variant` (canonical name or alias), else Wind's `LandRoute` (a
 *   route id `R30` or preset resolved through `ResolveRoute`), else the legacy
 *   profile flags `Mountain`, `Electron`, `BrowserProxy`, else `Browser`; an
 *   unknown `Variant` throws naming the known variants.
 * - `ShellForRoute(RouteOrID)` (from `RouteShell/Derive/ShellForRoute.ts`)
 *   maps a Wind route's `Shell`/`Workbench` to its Sky shell (`Node`,
 *   `Electron`, `Tauri` -> `Mountain`, `Browser` + `Workbench=Sky` ->
 *   `BrowserProxy`, else `Browser`).
 * - `PagesFor(Env?)` (from `RouteShell/Selection/PagesFor.ts`) returns the page
 *   variants a build emits: the selected variant alone, or for `LandRoute` the
 *   route's shell page plus `Mountain/WebviewHost` for Tauri routes;
 *   `Boot=true` appends every `Bundled/*` page on every selection path. When
 *   `LAND_REST_BUNDLE_MANIFEST` is set (`RestBundleOn`), the bundled pages are
 *   never appended: the Rest manifest supplies the workbench and `/Bundled/*`
 *   is not a second route.
 * - `PackForRoute(RouteOrID)` (from `RouteShell/Derive/PackForRoute.ts`)
 *   derives pack names from a Wind route record (`electron`, `browser`,
 *   `workbench`) when `Pack` is not set; `RouteOfShell(Variant)` (from
 *   `RouteShell/Derive/RouteOfShell.ts`) returns the shell's representative
 *   Wind route id.
 * - `WorkbenchTypeOf`, `EmbedderOf`, `BundledVariantFor`, `BundleOn`,
 *   `PackList` derive the page-level selections (`WorkbenchType`, embedder,
 *   bundled pack, worker-bundle flag) from `ShellTable` and the Wind shape;
 *   `LegacyEnvMapping`/`BundledPages` preserve the old env-flag and pack-name
 *   mappings.
 * - `WorkbenchCapabilityOf(Variant)` (from `RouteShell/Derive/
 *   WorkbenchCapabilityOf.ts`) returns the per-variant workbench feature cells
 *   (`WorkspaceTrust` is `Stock` and `SettingsSync` is `Stock` on every shell:
 *   `Public/product.json` declares the Land sync store
 *   `fiddee://sync-store`, answered by Mountain's
 *   `IPC::WindServiceHandlers::UserData::UserDataSync`). Shell pages bake
 *   `enableWorkspaceTrust` and `settingsSyncOptions` from that row.
 * - `MUST` be the only Sky module reading the shell/variant env flags; the
 *   pages and `Shell/*.astro` import these helpers instead of the process environment directly.
 *
 * ## Limits
 *
 * - Does not import `.astro` components (the `Shells` component map stays in
 *   `pages/[...Variant].astro`, gated against `Variants`).
 * - Does not read `.vscode/land-config.json` profiles or `.env.Land*`
 *   overlays; Wind's `Route.ts` owns profile/overlay preservation and `Env`
 *   carries the already-resolved values.
 */

export {
	BundledPages,
	LegacyEnvMapping,
	ShellTable,
	Variants,
} from "./RouteShell/Value.js";

export type {
	Embedder,
	PackName,
	ShellRow,
	Variant,
	WorkbenchCapability,
	WorkbenchType,
} from "./RouteShell/Type.js";

export {
	Active,
	BundleOn,
	Canonical,
	PackList,
	PagesFor,
	RestBundleOn,
} from "./RouteShell/Selection.js";

export {
	BridgeOf,
	BundledVariantFor,
	EmbedderOf,
	LayoutOfShape,
	PackForRoute,
	RouteOfShell,
	RoutesServedBy,
	ShellForRoute,
	ValidateShellRow,
	WorkbenchCapabilityOf,
	WorkbenchTypeOf,
} from "./RouteShell/Derive.js";
