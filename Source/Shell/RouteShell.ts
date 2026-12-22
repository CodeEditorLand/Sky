/**
 * # Sky/Source/Shell/RouteShell.ts: the Sky shell/page mapping onto Wind's single Route manifest.
 *
 * @module Sky/Shell/RouteShell
 *
 * ## Contract
 *
 * - `ShellTable` maps every existing Sky shell variant (`Browser`,
 *   `BrowserProxy`, `Electron`, `Mountain`, `Node`, `Bundled/Browser`,
 *   `Bundled/Electron`, `Bundled/Sessions`, `Bundled/Workbench`,
 *   `Mountain/WebviewHost`) to one row: `Variant`, `Page`, representative Wind
 *   `RouteID` plus every `Routes` id the shell serves, `Shape` (read from
 *   Wind's `RouteCatalog[RouteID].Shape` - never copied), `Boot`/`PackName`
 *   for bundled pages, and `Desktop` (embedder).
 * - `Variants`/`Variant` keep the shell variant names in the original order;
 *   `Active(Env?)` resolves the shell from `Variant` (canonical name or
 *   alias), else Wind's `LandRoute` (a route id `R30` or preset resolved
 *   through `ResolveRoute`), else the legacy profile flags `Mountain`,
 *   `Electron`, `BrowserProxy`, else `Browser`; an unknown `Variant` throws
 *   naming the known variants.
 * - `ShellForRoute(RouteOrID)` maps a Wind route's `Shell`/`Workbench` to its
 *   Sky shell (`Node`, `Electron`, `Tauri` -> `Mountain`, `Browser` +
 *   `Workbench=Sky` -> `BrowserProxy`, else `Browser`).
 * - `PagesFor(Env?)` returns the page variants a build emits: the selected
 *   variant alone, or for `LandRoute` the route's shell page plus
 *   `Mountain/WebviewHost` for Tauri routes; `Boot=true` appends every
 *   `Bundled/*` page on every selection path. When `LAND_REST_BUNDLE_MANIFEST`
 *   is set (`RestBundleOn`), the bundled pages are never appended: the Rest
 *   manifest supplies the workbench and `/Bundled/*` is not a second route.
 * - `PackForRoute(RouteOrID)` derives pack names from a Wind route record
 *   (`electron`, `browser`, `workbench`) when `Pack` is not set;
 *   `RouteOfShell(Variant)` returns the shell's representative Wind route id.
 * - `WorkbenchTypeOf`, `EmbedderOf`, `BundledVariantFor`, `BundleOn`,
 *   `PackList` derive the page-level selections (`WorkbenchType`, embedder,
 *   bundled pack, worker-bundle flag) from `ShellTable` and the Wind shape;
 *   `LegacyEnvMapping`/`BundledPages` preserve the old env-flag and pack-name
 *   mappings.
 * - `MUST` be the only Sky module reading the shell/variant env flags; the
 *   pages and `Shell/*.astro` import these helpers instead of `process.env`.
 *
 * ## Limits
 *
 * - Does not import `.astro` components (the `Shells` component map stays in
 *   `pages/[...Variant].astro`, gated against `Variants`).
 * - Does not read `.vscode/land-config.json` profiles or `.env.Land*`
 *   overlays; Wind's `Route.ts` owns profile/overlay preservation and `Env`
 *   carries the already-resolved values.
 */

import {
	RendererPlan,
	ResolveRoute,
	ValidateRoute,
	type Route,
} from "@codeeditorland/wind/Target/Configuration/Route.js";

import { RouteCatalog } from "@codeeditorland/wind/Target/Configuration/RouteCatalog.js";

/** Shell variant names, in the original `Variants` order. */
export const Variants = [
	"Browser",

	"BrowserProxy",

	"Electron",

	"Mountain",

	"Node",

	"Bundled/Browser",

	"Bundled/Electron",

	"Bundled/Sessions",

	"Bundled/Workbench",

	"Mountain/WebviewHost",
] as const;

/** Union of the shell variant names. */
export type Variant = (typeof Variants)[number];

/** Bundled workbench pack names (`Pack` env). */
export type PackName = "browser" | "electron" | "sessions" | "workbench";

/** Workbench layout kind `pages/index.astro` renders. */
export type WorkbenchType = "Electron" | "BrowserProxy" | "Browser" | "Default";

/** Embedder identifier baked into the workbench configuration. */
export type Embedder = "desktop" | "browser";

/** One Sky shell row mapped onto Wind's Route manifest. */
export interface ShellRow {

	readonly Variant: Variant;

	/** Route URL the shell page is served at. */
	readonly Page: string;

	/** Representative Wind route id (`R1`..`R43`). */
	readonly RouteID: string;

	/** Every Wind route id this shell serves. */
	readonly Routes: readonly string[];

	/** Wind catalog shape of `RouteID` (single manifest, never copied). */
	readonly Shape: (typeof RouteCatalog)[string]["Shape"];

	/** Whether the page is a bundled route (emitted only with `Boot=true` and its pack). */
	readonly Boot: boolean;

	/** Pack name for bundled pages (`Pack` env). */
	readonly PackName?: PackName;
}

const Row = (
	Variant: Variant,

	Page: string,

	RouteID: string,

	Routes: readonly string[],

	Extra: { readonly Boot?: boolean; readonly PackName?: PackName } = {},
): ShellRow => {

	const Entry = RouteCatalog[RouteID];

	if (Entry === undefined) {
		throw new Error(
			`RouteShell: unknown Wind route id "${RouteID}" for ${Variant}`,
		);
	}

	return {
		Boot: Extra.Boot ?? false,

		...(Extra.PackName === undefined ? {} : { PackName: Extra.PackName }),

		Page,

		RouteID,

		Routes,

		Shape: Entry.Shape,

		Variant,
	};
};

/** The Sky shell table: every shell preserved as a mapping onto Wind's Route catalog. */
export const ShellTable: Readonly<Record<Variant, ShellRow>> = {

	Browser: Row("Browser", "/Browser", "R1", ["R1", "R15", "R23", "R40"]),

	BrowserProxy: Row("BrowserProxy", "/BrowserProxy", "R8", ["R8"]),

	"Bundled/Browser": Row(
		"Bundled/Browser",

		"/Bundled/Browser",

		"R40",

		["R23", "R40"],

		{
			Boot: true,

			PackName: "browser",
		},
	),

	"Bundled/Electron": Row(
		"Bundled/Electron",

		"/Bundled/Electron",

		"R7",

		["R7"],

		{ Boot: true, PackName: "electron" },
	),

	"Bundled/Sessions": Row(
		"Bundled/Sessions",

		"/Bundled/Sessions",

		"R40",

		["R40"],

		{ Boot: true, PackName: "sessions" },
	),

	"Bundled/Workbench": Row(
		"Bundled/Workbench",

		"/Bundled/Workbench",

		"R30",

		["R5", "R14", "R30", "R31", "R32", "R39"],

		{ Boot: true, PackName: "workbench" },
	),

	Electron: Row("Electron", "/Electron", "R7", ["R7"]),

	Mountain: Row("Mountain", "/Mountain", "R3", [
		"R2",

		"R3",

		"R4",

		"R5",

		"R6",

		"R9",

		"R10",

		"R11",

		"R12",

		"R14",

		"R16",

		"R17",

		"R18",

		"R20",

		"R21",

		"R22",

		"R24",

		"R25",

		"R26",

		"R27",

		"R28",

		"R29",

		"R30",

		"R31",

		"R32",

		"R35",

		"R36",

		"R37",

		"R38",

		"R39",

		"R41",

		"R42",

		"R43",
	]),

	"Mountain/WebviewHost": Row(
		"Mountain/WebviewHost",

		"/Mountain/WebviewHost",

		"R35",

		["R35", "R36", "R37"],
	),

	Node: Row("Node", "/Node", "R33", ["R13", "R33", "R34"]),
};

/** Legacy env flags preserved as a mapping onto shell variants. */
export const LegacyEnvMapping: Readonly<Record<string, Variant>> = {

	BrowserProxy: "BrowserProxy",

	Electron: "Electron",

	Mountain: "Mountain",
};

/** Bundled pack names preserved as a mapping onto bundled shell pages. */
export const BundledPages: Readonly<Record<PackName, Variant>> = {

	browser: "Bundled/Browser",

	electron: "Bundled/Electron",

	sessions: "Bundled/Sessions",

	workbench: "Bundled/Workbench",
};

const Aliases: Readonly<Record<string, Variant>> = {

	browser: "Browser",

	browserproxy: "BrowserProxy",

	bundled: "Bundled/Workbench",

	"bundled/browser": "Bundled/Browser",

	"bundled/electron": "Bundled/Electron",

	"bundled/sessions": "Bundled/Sessions",

	"bundled/workbench": "Bundled/Workbench",

	electron: "Electron",

	mountain: "Mountain",

	"mountain/webviewhost": "Mountain/WebviewHost",

	node: "Node",
};

/** Resolve a variant name (case-insensitive, aliases included) or throw naming the known variants. */
export function Canonical(Value: string): Variant {

	const Match = Aliases[Value.trim().toLowerCase()];

	if (Match !== undefined) return Match;

	throw new Error(
		`Unknown Variant "${Value}". Known: ${Variants.join(", ")}`,
	);
}

/** Parse the `Pack` env value into lower-case pack names. */
export function PackList(Env: NodeJS.ProcessEnv = process.env): string[] {

	return (Env["Pack"] ?? "")
		.split(/\s+/)
		.map((Name) => Name.trim().toLowerCase())
		.filter(Boolean);
}

/** Worker-bundle flag: `Bundle=true` or `Variant=bundled`. */
export function BundleOn(Env: NodeJS.ProcessEnv = process.env): boolean {

	return (
		Env["Bundle"] === "true" ||
		(Env["Variant"] ?? "").trim().toLowerCase() === "bundled"
	);
}

/**
 * Whether a Rest workbench bundle manifest is supplied
 * (`LAND_REST_BUNDLE_MANIFEST`). Manifest mode makes the manifest, not
 * `Pack`/`Boot`/`Bundle`, authoritative for the workbench entry.
 */
export function RestBundleOn(Env: NodeJS.ProcessEnv = process.env): boolean {

	return (Env["LAND_REST_BUNDLE_MANIFEST"] ?? "").trim().length > 0;
}

/** Workbench layout kind for a shell variant, derived from its Wind route shape. */
export function LayoutOfShape(Shape: ShellRow["Shape"]): WorkbenchType {

	if (Shape.Shell === "Electron" || Shape.Shell === "Tauri")

		return "Electron";

	if (Shape.Shell === "Node") return "Default";

	if (Shape.Shell === "Browser") {
		return Shape.Workbench === "Sky" ? "BrowserProxy" : "Browser";
	}

	return "Default";
}

/** Workbench layout kind of a shell variant. */
export function WorkbenchTypeOf(Variant: Variant): WorkbenchType {

	return LayoutOfShape(ShellTable[Variant].Shape);
}

/** Embedder identifier of a shell variant (`desktop` for Electron/Tauri shells). */
export function EmbedderOf(Variant: Variant): Embedder {

	const Shell = ShellTable[Variant].Shape.Shell;

	return Shell === "Electron" || Shell === "Tauri" ? "desktop" : "browser";
}

/** Sky shell for a Wind route (or route id). */
export function ShellForRoute(Input: Route | string): Variant {

	const Route =
		typeof Input === "string" ? ResolveRoute({ LandRoute: Input }) : Input;

	if (Route.Shell === "Node") return "Node";

	if (Route.Shell === "Electron") return "Electron";

	if (Route.Shell === "Tauri") return "Mountain";

	return Route.Workbench === "Sky" ? "BrowserProxy" : "Browser";
}

/**
 * Resolve the active shell variant: `Variant` env (canonical name/alias), else
 * Wind `LandRoute` (route id or preset), else `Mountain`/`Electron`/
 * `BrowserProxy` profile flags, else `Browser`.
 */
export function Active(Env: NodeJS.ProcessEnv = process.env): Variant {

	const Explicit = (Env["Variant"] ?? "").trim();

	if (Explicit) return Canonical(Explicit);

	const LandRoute = (Env["LandRoute"] ?? "").trim();

	if (LandRoute) return ShellForRoute(ResolveRoute({ LandRoute }));

	if (Env["Mountain"] === "true") return "Mountain";

	if (Env["Electron"] === "true") return "Electron";

	if (Env["BrowserProxy"] === "true") return "BrowserProxy";

	return "Browser";
}

/**
 * Page variants a build emits: the selected variant (plus every bundled page
 * with `Boot=true`), or the pages of the Wind `LandRoute` (shell page,
 * `Mountain/WebviewHost` for Tauri routes, and the matching bundled page when
 * `Boot=true` and `Pack` lists it).
 */
export function PagesFor(Env: NodeJS.ProcessEnv = process.env): Variant[] {

	const Boot = Env["Boot"] === "true";

	const Bundled = RestBundleOn(Env)

		? []
		: Variants.filter((Each) => ShellTable[Each].Boot);

	const Explicit = (Env["Variant"] ?? "").trim();

	if (Explicit) {
		const Selected = Canonical(Explicit);

		return Boot
			? [Selected, ...Bundled.filter((Each) => Each !== Selected)]
			: [Selected];
	}

	const LandRoute = (Env["LandRoute"] ?? "").trim();

	if (LandRoute) {
		const Base = ShellForRoute(ResolveRoute({ LandRoute }));

		const Pages: Variant[] = [Base];

		if (Base === "Mountain") Pages.push("Mountain/WebviewHost");

		if (Boot) {
			for (const Each of Bundled) {
				if (!Pages.includes(Each)) Pages.push(Each);
			}
		}

		return Pages;
	}

	const Selected = Active(Env);

	return Boot
		? [Selected, ...Bundled.filter((Each) => Each !== Selected)]
		: [Selected];
}

/**
 * Pack names derived from a Wind route record when `Pack` is not set:
 * `electron` for Electron shells, `browser` for Browser+Bundled, `workbench`
 * for Tauri+Bundled, otherwise none.
 */
export function PackForRoute(Input: Route | string): PackName[] {

	const Route =
		typeof Input === "string" ? ResolveRoute({ LandRoute: Input }) : Input;

	if (Route.Shell === "Electron") return ["electron"];

	if (Route.Shell === "Browser" && Route.Workbench === "Bundled") {
		return ["browser"];
	}

	if (
		Route.Shell === "Tauri" &&
		(Route.Workbench === "Bundled" || Route.Workbench === "Embedded")
	) {
		return ["workbench"];
	}

	return [];
}

/** Representative Wind route id of a shell variant (`ShellTable[Variant].RouteID`). */
export function RouteOfShell(Variant: Variant): string {

	return ShellTable[Variant].RouteID;
}

/**
 * Bundled pack variant `pages/index.astro` prefers when `Boot=true`: the pack
 * name matching the active shell's workbench layout (`electron` or `browser`),
 * the variant's own pack for an explicit `Bundled/*` shell, else `null`.
 */
export function BundledVariantFor(
	Variant: Variant = Active(),

	Env: NodeJS.ProcessEnv = process.env,
): PackName | null {

	if (Env["Boot"] !== "true") return null;

	if (RestBundleOn(Env)) return null;

	const Packs = PackList(Env);

	// An explicitly selected bundled shell keeps its own pack; the layout
	// lookup below derives from the shell shape and cannot distinguish the
	// four bundled pages from each other.
	if (Variant.startsWith("Bundled/")) {
		const OwnPack = ShellTable[Variant].PackName;

		return OwnPack !== undefined && Packs.includes(OwnPack)

			? OwnPack
			: null;
	}

	const Type = WorkbenchTypeOf(Variant);

	if (Type !== "Electron" && Type !== "Browser") return null;

	const Name = Type.toLowerCase();

	return Packs.includes(Name) ? (Name as PackName) : null;
}

/** Whether a shell row's shape validates against Wind's route invariants. */
export function ValidateShellRow(Row: ShellRow): string[] {

	const Entry = RouteCatalog[Row.RouteID];

	if (Entry === undefined)

		return [`RouteShell: unknown RouteId ${Row.RouteID}`];

	const Axes = {
		Hosts: "Single",

		Offline: false,

		Windows: "Single",

		Workspace: "Single",

		...(Entry.Axes ?? {}),
	} as const;

	return ValidateRoute({ ...Row.Shape, Axes });
}

/** Route ids whose pages include the given shell variant. */
export function RoutesServedBy(Variant: Variant): readonly string[] {

	return ShellTable[Variant].Routes;
}

/** Renderer bridge of a shell's representative Wind route (from `RendererPlan`). */
export function BridgeOf(Variant: Variant): string {

	return RendererPlan(
		ResolveRoute({ LandRoute: ShellTable[Variant].RouteID }),
	).Bridge;
}
