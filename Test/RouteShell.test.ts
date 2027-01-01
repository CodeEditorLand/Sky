/**
 * # Sky/Test/RouteShell.test.ts: Sky shell/page selection over Wind's single Route manifest.
 *
 * @module Test/RouteShell
 *
 * ## Contract
 *
 * - `ShellTable preserves every existing shell`: keys equal `Variants` (the 10
 *   original names in order); every row's `RouteID` and `Routes` exist in
 *   Wind's `RouteCatalog`; `Shape` is identical to
 *   `RouteCatalog[RouteID].Shape` (never copied); the row validates with
 *   `ValidateShellRow`; bundled rows are `Boot: true` with their `PackName`
 *   and non-bundled rows are `Boot: false` without one.
 * - `layouts and embedder derive from the Wind route shape`: `WorkbenchTypeOf`
 *   and `EmbedderOf` for every variant match the route-shape mapping
 *   (Browser->Browser, BrowserProxy->BrowserProxy, Electron/Mountain/
 *   Bundled-Electron/Bundled-Workbench/WebviewHost->Electron, Node->Default,
 *   Bundled-Browser/Sessions->Browser; desktop only for Electron/Tauri shells).
 * - `ShellForRoute maps Wind routes to Sky shells`: R1/R15/R19/R29/R41 -> Browser,
 *   R8/R41 -> BrowserProxy, R7 -> Electron, R3/R5/R30/R35 -> Mountain,
 *   R13/R33/R34 -> Node, R40 -> Browser.
 * - `Active selects Variant then LandRoute then profile flags`: explicit
 *   `Variant` (case-insensitive, alias `bundled` -> `Bundled/Workbench`), else
 *   `LandRoute` resolved through Wind `ResolveRoute`, else `Mountain`/`Electron`/
 *   `BrowserProxy` flags, else `Browser`; unknown `Variant` throws naming the
 *   known variants.
 * - `PagesFor emits the route's pages`: explicit `Variant` alone (plus every
 *   bundled page with `Boot=true`); `LandRoute` emits the shell page, adds
 *   `Mountain/WebviewHost` for Tauri routes, and `Boot=true` appends every
 *   bundled page on every selection path; profile/default selection follows
 *   the same bundled rule.
 * - `every R1-R43 family emits valid Sky pages and covers every shell`: for
 *   each route id, `PagesFor({ LandRoute: id })` is non-empty, duplicate-free,
 *   contains the shell page from `ShellForRoute` and `Mountain/WebviewHost` for
 *   Tauri routes; with `Boot=true` it contains every bundled page; the union
 *   over R1-R43 covers all ten shell variants.
 * - `PackForRoute derives pack names from the Route record`: R30/R31/R5 ->
 *   `workbench`, R7 -> `electron`, R40/R18 -> `browser`, R3/R1/R33/R41 -> none;
 *   `RouteOfShell` equals `ShellTable[Variant].Body.RouteID`.
 * - `astro.config consumes RouteShell`: the config imports `BundledPages`,
 *   `Canonical`, `PackForRoute`, `PackList` from `./Source/Shell/RouteShell`
 *   and carries no hardcoded bundled-variant list or `Pack` env parse.
 * - `Maintain Pages and Build consume the Route record`: the authored
 *   `AUTHORED_ROUTES` fallback in
 *   `Maintain/Configuration/Source/Build/Resolution/Route/Shell/AUTHORED_ROUTES.rs`
 *   matches `ShellTable[Variant].Body.RouteID` for every shell; `Route_Of`
 *   delegates to `Route::Preset::Route_Of::Fn` (which reads the reflected
 *   `routeShell.json` fact first); `Apply_Shell` writes `LandRoute`;
 *   `Knowledge/Pages/Fn.rs` resolves `--Variant` through `Route_Env::Fn`
 *   instead of passing a raw `Variant` env name.
 * - `BundledVariantFor selects pack names only when Boot`: `electron` for
 *   Electron/Mountain layouts, `browser` for Browser, `null` for BrowserProxy/
 *   Node or without Boot or without the pack; an explicit `Bundled/*` shell
 *   selects its own pack (`browser`, `electron`, `sessions`, `workbench`).
 * - `legacy flags and bundled pages stay mapped`: `LegacyEnvMapping` and
 *   `BundledPages` preserve the old flag/pack mappings; `PackList` parses
 *   whitespace case-insensitively; `BundleOn` covers `Bundle=true` and
 *   `Variant=bundled`.
 * - `no duplicate shell/variant env copies remain`: `Source/pages/index.astro`,
 *   `Source/pages/[...Variant].astro`, `Source/Shell/Variants.ts` and every
 *   `Source/Shell/*.astro`/`Bundled/*.astro` contain no `process.env`; the
 *   `RouteShell` leaves import Wind's `Route.js` and `RouteCatalog.js`; the
 *   guarded `Variant` branches in `[...Variant].astro` cover exactly the
 *   `Variants`, each importing its own `../Shell/<Variant>.astro` under the
 *   canonical `__LAND_PAGE_<Variant>__` define.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Reads repository files for the env-copy gate; does not render `.astro`
 *   pages or run Astro's build.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { ResolveRoute } from "@codeeditorland/wind/Target/Configuration/Route.js";
import { RouteCatalog } from "@codeeditorland/wind/Target/Configuration/RouteCatalog.js";
import { describe, expect, it } from "vitest";

import {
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
	RouteOfShell,
	ShellForRoute,
	ShellTable,
	ValidateShellRow,
	Variants,
	WorkbenchTypeOf,
} from "../Source/Shell/RouteShell.js";
import DecodeShellRow from "../Source/Shell/RouteShell/Internal/Row.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const Root = path.resolve(Here, "..");

const Env = (Values: Record<string, string> = {}): NodeJS.ProcessEnv =>
	Values as NodeJS.ProcessEnv;

describe("Sky RouteShell", () => {
	it("ShellTable preserves every existing shell", () => {
		expect(Object.keys(ShellTable).sort()).toEqual(
			[...Variants].sort((A, B) => (A < B ? -1 : A > B ? 1 : 0)),
		);

		expect([...Variants]).toEqual([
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
		]);

		for (const Variant of Variants) {
			const Row = ShellTable[Variant];

			expect(Row.Body.Variant, Variant).toBe(Variant);

			expect(Row.Body.Page.startsWith("/"), Variant).toBe(true);

			const Entry = RouteCatalog[Row.Body.RouteID];

			expect(
				Entry,

				`${Variant} RouteID ${Row.Body.RouteID}`,
			).toBeDefined();

			expect(Entry!.Body.Shape, `${Variant} Shape`).toEqual(
				DecodeShellRow(Row).Shape,
			);

			expect(Row.Body.Routes.length, `${Variant} Routes`).toBeGreaterThan(
				0,
			);

			for (const ID of Row.Body.Routes) {
				expect(
					RouteCatalog[ID],

					`${Variant} route ${ID}`,
				).toBeDefined();
			}

			expect(ValidateShellRow(Row), Variant).toEqual([]);

			if (Variant.startsWith("Bundled/")) {
				expect(Row.Body.Boot, Variant).toBe(true);

				expect(Row.Body.PackName, Variant).toBeDefined();
			} else {
				expect(Row.Body.Boot, Variant).toBe(false);

				expect(Row.Body.PackName, Variant).toBeUndefined();
			}
		}
	});

	it("layouts and embedder derive from the Wind route shape", () => {
		const Layouts: Record<string, string> = {
			Browser: "Browser",

			BrowserProxy: "BrowserProxy",

			"Bundled/Browser": "Browser",

			"Bundled/Electron": "Electron",

			"Bundled/Sessions": "Browser",

			"Bundled/Workbench": "Electron",

			Electron: "Electron",

			Mountain: "Electron",

			"Mountain/WebviewHost": "Electron",

			Node: "Default",
		};

		const Embedders: Record<string, string> = {
			Browser: "browser",

			BrowserProxy: "browser",

			"Bundled/Browser": "browser",

			"Bundled/Electron": "desktop",

			"Bundled/Sessions": "browser",

			"Bundled/Workbench": "desktop",

			Electron: "desktop",

			Mountain: "desktop",

			"Mountain/WebviewHost": "desktop",

			Node: "browser",
		};

		for (const Variant of Variants) {
			expect(WorkbenchTypeOf(Variant), Variant).toBe(Layouts[Variant]);

			expect(EmbedderOf(Variant), Variant).toBe(Embedders[Variant]);
		}
	});

	it("ShellForRoute maps Wind routes to Sky shells", () => {
		const Expected: Record<string, string> = {
			R1: "Browser",

			R13: "Node",

			R15: "Browser",

			R18: "Mountain",

			R19: "Mountain",

			R21: "Mountain",

			R22: "Mountain",

			R29: "Mountain",

			R3: "Mountain",

			R30: "Mountain",

			R33: "Node",

			R34: "Node",

			R35: "Mountain",

			R40: "Browser",

			R41: "Mountain",

			R5: "Mountain",

			R7: "Electron",

			R8: "BrowserProxy",
		};

		for (const [ID, Variant] of Object.entries(Expected)) {
			expect(ShellForRoute(ID), ID).toBe(Variant);

			expect(ShellForRoute(ResolveRoute({ LandRoute: ID })), ID).toBe(
				Variant,
			);
		}
	});

	it("Active selects Variant then LandRoute then profile flags", () => {
		expect(Active(Env({ Variant: "mountain" }))).toBe("Mountain");

		expect(Active(Env({ Variant: "BUNDLED/WORKBENCH" }))).toBe(
			"Bundled/Workbench",
		);

		expect(Active(Env({ Variant: "bundled" }))).toBe("Bundled/Workbench");

		expect(Active(Env({ LandRoute: "R30" }))).toBe("Mountain");

		expect(Active(Env({ LandRoute: "R33" }))).toBe("Node");

		expect(Active(Env({ LandRoute: "R7" }))).toBe("Electron");

		expect(Active(Env({ LandRoute: "R40" }))).toBe("Browser");

		expect(Active(Env({ LandRoute: "R8" }))).toBe("BrowserProxy");

		expect(Active(Env({ Mountain: "true" }))).toBe("Mountain");

		expect(Active(Env({ Electron: "true" }))).toBe("Electron");

		expect(Active(Env({ BrowserProxy: "true" }))).toBe("BrowserProxy");

		expect(Active(Env({}))).toBe("Browser");

		expect(() => Canonical("Nope")).toThrow(
			/Unknown Variant "Nope"\. Known: Browser, BrowserProxy/,
		);

		expect(() => Active(Env({ Variant: "Nope" }))).toThrow(
			/Unknown Variant "Nope"/,
		);
	});

	it("PagesFor emits the route's pages", () => {
		expect(PagesFor(Env({ Variant: "Mountain" }))).toEqual(["Mountain"]);

		expect(PagesFor(Env({ Boot: "true", Variant: "Mountain" }))).toEqual([
			"Mountain",

			"Bundled/Browser",

			"Bundled/Electron",

			"Bundled/Sessions",

			"Bundled/Workbench",
		]);

		expect(PagesFor(Env({ LandRoute: "R30" }))).toEqual([
			"Mountain",

			"Mountain/WebviewHost",
		]);

		expect(
			PagesFor(
				Env({
					Boot: "true",
					LandRoute: "R30",
					Pack: "workbench electron",
				}),
			),
		).toEqual([
			"Mountain",

			"Mountain/WebviewHost",

			"Bundled/Browser",

			"Bundled/Electron",

			"Bundled/Sessions",

			"Bundled/Workbench",
		]);

		expect(
			PagesFor(Env({ Boot: "true", LandRoute: "R5", Pack: "electron" })),
		).toEqual([
			"Mountain",

			"Mountain/WebviewHost",

			"Bundled/Browser",

			"Bundled/Electron",

			"Bundled/Sessions",

			"Bundled/Workbench",
		]);

		expect(
			PagesFor(Env({ Boot: "true", LandRoute: "R40", Pack: "browser" })),
		).toEqual([
			"Browser",

			"Bundled/Browser",

			"Bundled/Electron",

			"Bundled/Sessions",

			"Bundled/Workbench",
		]);

		expect(
			PagesFor(Env({ Boot: "true", LandRoute: "R7", Pack: "electron" })),
		).toEqual([
			"Electron",

			"Bundled/Browser",

			"Bundled/Electron",

			"Bundled/Sessions",

			"Bundled/Workbench",
		]);

		expect(PagesFor(Env({ LandRoute: "R33" }))).toEqual(["Node"]);

		expect(PagesFor(Env({ LandRoute: "R1" }))).toEqual(["Browser"]);

		expect(PagesFor(Env({}))).toEqual(["Browser"]);

		expect(PagesFor(Env({ Mountain: "true" }))).toEqual(["Mountain"]);

		expect(() => PagesFor(Env({ LandRoute: "R999" }))).toThrow(
			/LandRoute 'R999' is unknown/,
		);
	});

	it("BundledVariantFor selects pack names only when Boot", () => {
		expect(
			BundledVariantFor(
				"Mountain",

				Env({ Boot: "true", Pack: "workbench electron" }),
			),
		).toBe("electron");

		expect(
			BundledVariantFor(
				"Electron",

				Env({ Boot: "true", Pack: "electron" }),
			),
		).toBe("electron");

		expect(
			BundledVariantFor(
				"Browser",

				Env({ Boot: "true", Pack: "browser" }),
			),
		).toBe("browser");

		expect(
			BundledVariantFor(
				"Browser",

				Env({ Boot: "true", Pack: "electron" }),
			),
		).toBeNull();

		expect(
			BundledVariantFor(
				"BrowserProxy",

				Env({ Boot: "true", Pack: "browser" }),
			),
		).toBeNull();

		expect(
			BundledVariantFor("Node", Env({ Boot: "true", Pack: "browser" })),
		).toBeNull();

		expect(
			BundledVariantFor("Mountain", Env({ Pack: "electron" })),
		).toBeNull();

		expect(BundledVariantFor("Mountain", Env({ Boot: "true" }))).toBeNull();

		expect(
			BundledVariantFor(
				"Bundled/Workbench",

				Env({ Boot: "true", Pack: "workbench" }),
			),
		).toBe("workbench");

		expect(
			BundledVariantFor(
				"Bundled/Sessions",

				Env({ Boot: "true", Pack: "sessions" }),
			),
		).toBe("sessions");

		expect(
			BundledVariantFor(
				"Bundled/Browser",

				Env({ Boot: "true", Pack: "browser" }),
			),
		).toBe("browser");

		expect(
			BundledVariantFor(
				"Bundled/Electron",

				Env({ Boot: "true", Pack: "electron" }),
			),
		).toBe("electron");

		expect(
			BundledVariantFor(
				"Bundled/Workbench",

				Env({ Boot: "true", Pack: "browser" }),
			),
		).toBeNull();

		expect(
			BundledVariantFor(
				"Bundled/Workbench",

				Env({ Pack: "workbench" }),
			),
		).toBeNull();
	});

	it("every R1-R43 family emits valid Sky pages and covers every shell", () => {
		const Covered = new Set<string>();

		for (let Index = 1; Index <= 43; Index += 1) {
			const ID = `R${Index}`;

			if (ID === "R17") {
				expect(() => PagesFor(Env({ LandRoute: ID })), ID).toThrow(
					/Workbench=Server requires Transport=ServerWS/,
				);

				continue;
			}

			const Pages = PagesFor(Env({ LandRoute: ID }));

			expect(Pages.length, ID).toBeGreaterThan(0);

			expect(new Set(Pages).size, ID).toBe(Pages.length);

			for (const Page of Pages) {
				expect(Variants, `${ID} page ${Page}`).toContain(Page);
			}

			expect(Pages, ID).toContain(ShellForRoute(ID));

			if (ResolveRoute({ LandRoute: ID }).Shell === "Tauri") {
				expect(Pages, ID).toContain("Mountain/WebviewHost");
			}

			const Booted = PagesFor(Env({ Boot: "true", LandRoute: ID }));

			for (const Bundled of [
				"Bundled/Browser",

				"Bundled/Electron",

				"Bundled/Sessions",

				"Bundled/Workbench",
			]) {
				expect(Booted, `${ID} boot`).toContain(Bundled);
			}

			for (const Page of [...Pages, ...Booted]) Covered.add(Page);
		}

		for (const Variant of Variants) {
			expect(Covered.has(Variant), Variant).toBe(true);
		}
	});

	it("PackForRoute derives pack names from the Route record", () => {
		expect(PackForRoute("R30")).toEqual(["workbench"]);

		expect(PackForRoute("R31")).toEqual(["workbench"]);

		expect(PackForRoute("R39")).toEqual(["workbench"]);

		expect(PackForRoute("R5")).toEqual([]);

		expect(PackForRoute("R7")).toEqual(["electron"]);

		expect(PackForRoute("R40")).toEqual(["browser"]);

		expect(PackForRoute("R23")).toEqual(["browser"]);

		expect(PackForRoute("R18")).toEqual([]);

		expect(PackForRoute("R3")).toEqual([]);

		expect(PackForRoute("R1")).toEqual([]);

		expect(PackForRoute("R33")).toEqual([]);

		expect(PackForRoute("R41")).toEqual([]);

		for (const Variant of Variants) {
			expect(RouteOfShell(Variant), Variant).toBe(
				ShellTable[Variant].Body.RouteID,
			);
		}
	});

	it("astro.config consumes RouteShell", () => {
		const Config = fs.readFileSync(
			path.join(Root, "astro.config.ts"),

			"utf8",
		);

		expect(Config).toMatch(/from "\.\/Source\/Shell\/RouteShell"/);

		expect(Config).toMatch(/BundledPages/);

		expect(Config).toMatch(/PackForRoute/);

		expect(Config).toMatch(/PackList/);

		expect(Config).toMatch(/Canonical/);

		expect(Config).not.toMatch(/const BundledVariants = \[/);

		expect(Config).not.toMatch(/process\.env\["Pack"\]/);
	});

	it("Maintain Pages and Build consume the Route record", () => {
		const Resolution = path.resolve(
			Root,

			"../Maintain/Configuration/Source/Build/Resolution",
		);

		const RouteOf = fs.readFileSync(
			path.join(Resolution, "Variant/Route/Route_Of.rs"),

			"utf8",
		);

		expect(RouteOf).toMatch(/pub fn Fn\(Shell:&str\) -> &'static str \{/);

		expect(RouteOf).toMatch(
			/crate::Build::Resolution::Route::Preset::Route_Of::Fn\(Shell\)/,
		);

		// The canonical preset lookup reads the reflected `routeShell.json`
		// fact first and falls back to the authored table below.
		const Preset = fs.readFileSync(
			path.join(Resolution, "Route/Preset/Route_Of.rs"),

			"utf8",
		);

		expect(Preset).toMatch(/Shell_Routes\(\)\.iter\(\)\.find\(/);

		const Table = fs
			.readFileSync(
				path.join(Resolution, "Route/Shell/AUTHORED_ROUTES.rs"),

				"utf8",
			)
			.match(
				/pub\(crate\) const Const:&\[\(&str, &str\)\] = &\[([\s\S]*?)\n\];/,
			)?.[1];

		expect(Table, "AUTHORED_ROUTES table").toBeDefined();

		const Entries = Array.from(
			Table!.matchAll(/\("([^"]+)", "(R\d+)"\),/g),
		).map((Match) => [Match[1]!, Match[2]!] as const);

		expect(Entries.length).toBe(Variants.length);

		for (const [Shell, Route] of Entries) {
			expect(
				ShellTable[Shell as keyof typeof ShellTable],

				Shell,
			).toBeDefined();

			expect(
				ShellTable[Shell as keyof typeof ShellTable].Body.RouteID,

				Shell,
			).toBe(Route);
		}

		expect(
			fs.readFileSync(
				path.join(Resolution, "Variant/Shell/Apply_Shell.rs"),

				"utf8",
			),
		).toMatch(
			/Environment\.insert\("LandRoute"\.to_string\(\), Route_Of\(Shell\)\.to_string\(\)\);/,
		);

		const Pages = fs.readFileSync(
			path.resolve(
				Root,

				"../Maintain/Configuration/Source/Knowledge/Pages/Fn.rs",
			),

			"utf8",
		);

		expect(Pages).toMatch(
			/crate::Build::Resolution::Variant::Route::Route_Env::Fn\(Variant\)/,
		);

		expect(Pages).not.toMatch(/\("Variant", Variant\)/);
	});

	it("legacy flags and bundled pages stay mapped", () => {
		expect(LegacyEnvMapping).toEqual({
			BrowserProxy: "BrowserProxy",

			Electron: "Electron",

			Mountain: "Mountain",
		});

		expect(BundledPages).toEqual({
			browser: "Bundled/Browser",

			electron: "Bundled/Electron",

			sessions: "Bundled/Sessions",

			workbench: "Bundled/Workbench",
		});

		expect(PackList(Env({ Pack: "  Workbench   ELECTRON " }))).toEqual([
			"workbench",

			"electron",
		]);

		expect(PackList(Env({}))).toEqual([]);

		expect(BundleOn(Env({ Bundle: "true" }))).toBe(true);

		expect(BundleOn(Env({ Variant: "bundled" }))).toBe(true);

		expect(BundleOn(Env({}))).toBe(false);
	});

	it("no duplicate shell/variant env copies remain", () => {
		const Files = [
			"Source/pages/index.astro",

			"Source/pages/[...Variant].astro",

			"Source/Shell/Variants.ts",

			"Source/Shell/Browser.astro",

			"Source/Shell/BrowserProxy.astro",

			"Source/Shell/Electron.astro",

			"Source/Shell/Mountain.astro",

			"Source/Shell/Bundled/Browser.astro",

			"Source/Shell/Bundled/Electron.astro",

			"Source/Shell/Bundled/Sessions.astro",

			"Source/Shell/Bundled/Workbench.astro",
		];

		for (const File of Files) {
			expect(
				fs.readFileSync(path.join(Root, File), "utf8"),

				File,
			).not.toMatch(/process\.env/);
		}

		const RowSource = fs.readFileSync(
			path.join(Root, "Source/Shell/RouteShell/Internal/Row.ts"),

			"utf8",
		);

		expect(
			fs.readFileSync(
				path.join(
					Root,

					"Source/Shell/RouteShell/Derive/ShellForRoute.ts",
				),

				"utf8",
			),
		).toMatch(/@codeeditorland\/wind\/Target\/Configuration\/Route\.js/);

		expect(RowSource).toMatch(
			/@codeeditorland\/wind\/Target\/Configuration\/RouteCatalog\.js/,
		);

		const Shells = Array.from(
			fs
				.readFileSync(
					path.join(Root, "Source/pages/[...Variant].astro"),

					"utf8",
				)
				.matchAll(
					/Variant === "([^"]+)" &&\s*__LAND_PAGE_([A-Z0-9_]+)__\s*\)\s*\{\s*Shell = \(await import\("\.\.\/Shell\/([^"]+)\.astro"\)\)\.default;/g,
				),
		).map((Match) => ({
			Guard: Match[2]!,

			Path: Match[3]!,

			Variant: Match[1]!,
		}));

		expect(
			Shells.map((Entry) => Entry.Variant)
				.slice()
				.sort(),
		).toEqual(
			[...Variants].slice().sort((A, B) => (A < B ? -1 : A > B ? 1 : 0)),
		);

		for (const Entry of Shells) {
			expect(Entry.Path, Entry.Variant).toBe(Entry.Variant);

			expect(Entry.Guard, Entry.Variant).toBe(
				Entry.Variant.toUpperCase().replace(/[^A-Z0-9]/g, "_"),
			);
		}
	});
});
