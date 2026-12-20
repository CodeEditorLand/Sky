/**
 * # Sky/Test/RouteShell.test.ts: Sky shell/page selection over Wind's single Route manifest.
 *
 * @module Test/RouteShell
 *
 * ## Contract
 *
 * - `ShellTable preserves every existing shell`: keys equal `Variants` (the 10
 *   original names in order); every row's `RouteId` and `Routes` exist in
 *   Wind's `RouteCatalog`; `Shape` is identical to
 *   `RouteCatalog[RouteId].Shape` (never copied); the row validates with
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
 *   `Mountain/WebviewHost` for Tauri routes, and adds the matching bundled page
 *   only with `Boot=true` and `Pack` listing it; profile/default selection
 *   follows the same bundled rule.
 * - `BundledVariantFor selects pack names only when Boot`: `electron` for
 *   Electron/Mountain layouts, `browser` for Browser, `null` for BrowserProxy/
 *   Node or without Boot or without the pack.
 * - `legacy flags and bundled pages stay mapped`: `LegacyEnvMapping` and
 *   `BundledPages` preserve the old flag/pack mappings; `PackList` parses
 *   whitespace case-insensitively; `BundleOn` covers `Bundle=true` and
 *   `Variant=bundled`.
 * - `no duplicate shell/variant env copies remain`: `Source/pages/index.astro`,
 *   `Source/pages/[...Variant].astro`, `Source/Shell/Variants.ts` and every
 *   `Source/Shell/*.astro`/`Bundled/*.astro` contain no `process.env`;
 *   `RouteShell.ts` imports Wind's `Route.js` and `RouteCatalog.js`; the
 *   `Shells` component map in `[...Variant].astro` has exactly the `Variants`
 *   keys.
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

import { describe, expect, it } from "vitest";

import {
	Active,
	BundledPages,
	BundledVariantFor,
	BundleOn,
	Canonical,
	EmbedderOf,
	LegacyEnvMapping,
	PackList,
	PagesFor,
	ShellForRoute,
	ShellTable,
	Variants,
	WorkbenchTypeOf,
} from "../Source/Shell/RouteShell.js";
import { ValidateShellRow } from "../Source/Shell/RouteShell.js";
import { RouteCatalog } from "@codeeditorland/wind/Target/Configuration/RouteCatalog.js";
import { ResolveRoute } from "@codeeditorland/wind/Target/Configuration/Route.js";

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

			expect(Row.Variant, Variant).toBe(Variant);

			expect(Row.Page.startsWith("/"), Variant).toBe(true);

			const Entry = RouteCatalog[Row.RouteId];

			expect(Entry, `${Variant} RouteId ${Row.RouteId}`).toBeDefined();

			expect(Row.Shape, `${Variant} Shape`).toEqual(Entry!.Shape);

			expect(Row.Routes.length, `${Variant} Routes`).toBeGreaterThan(0);

			for (const Id of Row.Routes) {
				expect(RouteCatalog[Id], `${Variant} route ${Id}`).toBeDefined();
			}

			expect(ValidateShellRow(Row), Variant).toEqual([]);

			if (Variant.startsWith("Bundled/")) {
				expect(Row.Boot, Variant).toBe(true);

				expect(Row.PackName, Variant).toBeDefined();
			} else {
				expect(Row.Boot, Variant).toBe(false);

				expect(Row.PackName, Variant).toBeUndefined();
			}
		}
	});

	it("layouts and embedder derive from the Wind route shape", () => {
		const Layouts: Record<string, string> = {
			Browser: "Browser",

			"Bundled/Browser": "Browser",

			"Bundled/Electron": "Electron",

			"Bundled/Sessions": "Browser",

			"Bundled/Workbench": "Electron",

			BrowserProxy: "BrowserProxy",

			Electron: "Electron",

			Mountain: "Electron",

			"Mountain/WebviewHost": "Electron",

			Node: "Default",
		};

		const Embedders: Record<string, string> = {
			Browser: "browser",

			"Bundled/Browser": "browser",

			"Bundled/Electron": "desktop",

			"Bundled/Sessions": "browser",

			"Bundled/Workbench": "desktop",

			BrowserProxy: "browser",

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

			R3: "Mountain",

			R5: "Mountain",

			R7: "Electron",

			R8: "BrowserProxy",

			R13: "Node",

			R15: "Browser",

			R18: "Browser",

			R19: "Browser",

			R21: "Browser",

			R22: "Browser",

			R29: "Browser",

			R30: "Mountain",

			R33: "Node",

			R34: "Node",

			R35: "Mountain",

			R40: "Browser",

			R41: "BrowserProxy",
		};

		for (const [Id, Variant] of Object.entries(Expected)) {
			expect(ShellForRoute(Id), Id).toBe(Variant);

			expect(ShellForRoute(ResolveRoute({ LandRoute: Id })), Id).toBe(Variant);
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
				Env({ Boot: "true", LandRoute: "R30", Pack: "workbench electron" }),
			),
		).toEqual(["Mountain", "Mountain/WebviewHost", "Bundled/Workbench"]);

		expect(
			PagesFor(Env({ Boot: "true", LandRoute: "R5", Pack: "electron" })),
		).toEqual(["Mountain", "Mountain/WebviewHost"]);

		expect(
			PagesFor(Env({ Boot: "true", LandRoute: "R40", Pack: "browser" })),
		).toEqual(["Browser", "Bundled/Browser"]);

		expect(
			PagesFor(Env({ Boot: "true", LandRoute: "R7", Pack: "electron" })),
		).toEqual(["Electron", "Bundled/Electron"]);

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
			BundledVariantFor("Electron", Env({ Boot: "true", Pack: "electron" })),
		).toBe("electron");

		expect(
			BundledVariantFor("Browser", Env({ Boot: "true", Pack: "browser" })),
		).toBe("browser");

		expect(
			BundledVariantFor("Browser", Env({ Boot: "true", Pack: "electron" })),
		).toBeNull();

		expect(BundledVariantFor("BrowserProxy", Env({ Boot: "true", Pack: "browser" }))).toBeNull();

		expect(BundledVariantFor("Node", Env({ Boot: "true", Pack: "browser" }))).toBeNull();

		expect(BundledVariantFor("Mountain", Env({ Pack: "electron" }))).toBeNull();

		expect(BundledVariantFor("Mountain", Env({ Boot: "true" }))).toBeNull();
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
			const Source = fs.readFileSync(path.join(Root, File), "utf8");

			expect(Source, File).not.toMatch(/process\.env/);
		}

		const Manifest = fs.readFileSync(
			path.join(Root, "Source/Shell/RouteShell.ts"),
			"utf8",
		);

		expect(Manifest).toMatch(
			/@codeeditorland\/wind\/Target\/Configuration\/Route\.js/,
		);

		expect(Manifest).toMatch(
			/@codeeditorland\/wind\/Target\/Configuration\/RouteCatalog\.js/,
		);

		const Page = fs.readFileSync(
			path.join(Root, "Source/pages/[...Variant].astro"),
			"utf8",
		);

		const Block = Page.match(/const Shells[\s\S]*?\n\};/)?.[0] ?? "";

		const Keys = Array.from(Block.matchAll(/\n\t(?:"([^"]+)"|(\w+))[:,]/g)).map(
			(Match) => Match[1] ?? Match[2]!,
		);

		expect(Keys.slice().sort()).toEqual(
			[...Variants].slice().sort((A, B) => (A < B ? -1 : A > B ? 1 : 0)),
		);
	});
});
