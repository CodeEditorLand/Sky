/**
 * # Sky/astro.config.ts: Astro/Vite build configuration for the Sky webview frontend
 *
 * @module Sky/astro.config
 *
 * ## Contract
 *
 * - `defineConfig({...})`: exports the Astro config with `outDir` `./Target`, `output` `static`, port 9999, `ResolveDefines`-backed `define` values, the `InjectModulePreload` integration and the `BundledEntryStubInactive` Vite plugin.
 * - `MUST NOT` copy, place or link the Rest compiled tree: the tree is referenced through `@codeeditorland/rest` (the app's resource map, `serve.js` and the bundler resolve it); Maintain `Pages` owns the Rest-tree readiness gate and the `Target/Static/Application` copies for the embedded resolver. The one exception is manifest mode, which verifies and copies only the files declared by `LAND_REST_BUNDLE_MANIFEST` into `Target/RestBundle/<variant>/`.
 * - `LAND_REST_BUNDLE_MANIFEST` switches Sky into manifest mode: `Pack`, `BundledInputs` and `BundledActive` are ignored (Vite never walks the Rest module graph), the manifest is validated at config load, the bundle files are copied in `astro:build:done`, and the preload walker follows only `_astro` chunks. Without the manifest, `Pack` selects bundled-workbench inputs from `Source/Workbench/Bundled/<Variant>/Entry.ts`; an empty `Pack` keeps `vs/**` external.
 * - `MUST NOT` emit `manualChunks` when `Pack` is active.
 *
 * ## Limits
 *
 * - Does not build the Rest tree; `Rest server` owns it.
 * - Does not send build telemetry in production or when `Capture=false` or `Report=false`; send errors are swallowed.
 * - Does not verify that `dev-server.pem` or `dev-server-key.pem` exist; they are read at config load.
 *
 * Because: Astro 7 rejects a function form of `rollupOptions.external`, so the externals are listed explicitly as strings and RegExps.
 */

import { existsSync, readdirSync } from "node:fs";

import { readFile, writeFile } from "node:fs/promises";

import { join, resolve } from "node:path";

import { fileURLToPath } from "node:url";

import {
	ReadEnvironment,
	ReadEnvironmentText,
} from "@codeeditorland/common/Generated/EnvironmentRegistry/Reader.js";

import { ResolveDefines } from "@codeeditorland/wind/Configuration/Defines.js";

// Wind's transport selection for the resolved route; paired with Sky's pure
// renderer-bridge mapping below so the bridge kind is baked, not re-derived
// at runtime in every page chunk.
import SelectTransport from "@codeeditorland/wind/Configuration/Route/Plan/SelectTransport.js";

// Wind's single route record is a pure function of the build environment.
// Resolve it once here and hand it to the client bundle as a literal define
// (`__LAND_ROUTE__`), so production bundles never run `ResolveRoute`, the
// profile/overlay/catalog tables it reads, or the route validator at startup.
import ResolveRoute from "@codeeditorland/wind/Configuration/Route/Resolve/ResolveRoute.js";

// Generated channel registry; its wire values own the route-prefix list
// projected into the static `__LAND_ROUTE_PREFIXES__` define.
import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

// Generated prefix → tier-capability mirror; projected against the resolved
// route tiers into the static `__LAND_ROUTE_TIER__` table.
import { ChannelRouteTier } from "@codeeditorland/wind/Target/IPC/ChannelRouteMap.js";

// Generated complete prefix → tier dispatch helper (capability projection plus
// the Mountain-owned pins), shared with the Rust knowledge DCE machine
// (`Maintain`'s `KnowledgeDCE` in `Element/Maintain/Configuration/Source/
// KnowledgeDCE/`) so `__LAND_ROUTE_DISPATCH__` and the machine's
// `RouteDispatch` plan cannot drift.
import { RouteDispatchOf } from "@codeeditorland/wind/Target/Service/TauriMainProcessService/Tier/Generated/RouteDispatch.js";

// -----------------------------------------------------------------------------
// BUILD PIPELINE NOTES
// -----------------------------------------------------------------------------
// The old plugin pipeline is retired: the compiled VS Code tree is
// produced by `Rest server` and served in place. What remains here is the
// page-shell build: `InjectModulePreload` (Sky's own chunks) and
// `BundledEntryStubInactive` (Sky's own bundled routes).
import { defineConfig } from "astro/config";

// -----------------------------------------------------------------------------
// IMPORT CONTEXT & TRIGGER DEBUG LOGGING
// -----------------------------------------------------------------------------
import { Host, Link, On } from "./Source/Function/Debug";

import { CopyRestBundle, ReadRestBundle } from "./Source/Function/RestBundle";

// Pure route → renderer bridge kind mapping shared with the runtime selector.
import { RendererBridgeKindOf } from "./Source/Function/Sky/Bridge/Function/RendererBridgeKind";

import {
	Active,
	BundledPages,
	BundledVariantFor,
	BundleOn,
	Canonical,
	PackForRoute,
	PackList,
	PagesFor,
	WorkbenchTypeOf,
} from "./Source/Shell/RouteShell";

// A Rest workbench bundle manifest (`LAND_REST_BUNDLE_MANIFEST`) switches Sky
// into manifest mode: Sky bundles only its own shell/Wind/Worker/overlay code
// and loads the workbench from the prebuilt Rest bundle. No manifest keeps the
// existing modules-mode paths untouched.
const RestBundleState = ReadRestBundle();

// The route record Wind would resolve at module load, resolved at build time.
// Any invalid route/dimension combination now fails the build instead of the
// first browser module evaluation.
const BakedRoute = ResolveRoute(ReadEnvironment());

// Compile-time renderer bridge kind: `"TauriBridge" | "gRPCBridge" |
// "BrowserBridge"`, resolved from the same pure mapping the runtime selector
// uses. Emitted as `__LAND_RENDERER_BRIDGE__` so `SelectBakedRendererBridge`
// folds to one factory call and Vite/Rollup drop the unused factories (and
// their transport imports, e.g. `@tauri-apps/api/core` on gRPC/browser routes).
const BakedRendererBridge = RendererBridgeKindOf(SelectTransport(BakedRoute));

// Build-time shim level: the route record already merges `TierShim` (env and
// overlay delta) over the defaults, so bake the resolved value. Always emitted
// so `Shim/Gate/Level.ts` is a literal even when unset (`None`), which lets
// Rollup drop the Shim/{EventInterceptor,AsyncProxy,QuickInputRedirect}
// modules and their dynamic imports.
const BakedTierShim = (BakedRoute.Tiers["Shim"] ?? "None").trim() || "None";

// -----------------------------------------------------------------------------
// BUILD-TIME PAGE / LAYOUT SELECTION DEFINES
// -----------------------------------------------------------------------------
// Sky's pages and Shell layouts branch on which shell, workbench layout and
// bundled pack this build emits. Those branches used to read runtime helpers
// over statically imported `.astro` components, so every layout's `<script>`
// graph entered the Rollup build for every profile. The values below are pure
// functions of the build environment: baking them as literal defines lets the
// bundler fold the inactive branches and drop the dead dynamic imports (and
// the chunks they would have produced).
const BakedVariant = Active(ReadEnvironment());

const BakedBundle = BundleOn(ReadEnvironment());

const BakedWorkbenchType = WorkbenchTypeOf(BakedVariant);

const BakedBundledVariant = RestBundleState
	? null
	: BundledVariantFor(BakedVariant, ReadEnvironment());

const BakedPages = PagesFor(ReadEnvironment());

// Shell pages whose boot graph loads Wind's preload/Install, which is the only
// code that sets `globalThis.__LAND_EXTHOST_NATIVE_RPC__ = true` at runtime.
const NativeRPCShellPages: ReadonlySet<string> = new Set([
	"Electron",

	"Mountain",

	"BrowserProxy",

	"Bundled/Electron",
]);

// Native extension-host RPC can only become active in a page that loads Wind's
// preload: the Tauri/Electron/BrowserProxy shells, the bundled Electron page,
// and an electron manifest. Every other emitted page (Browser/Node shells,
// bundled browser/sessions/workbench pages, browser manifests) can never set
// the flag, so the define below bakes `false` for them.
const NativeRPCPossible =
	BakedPages.some((Page) => NativeRPCShellPages.has(Page)) ||
	RestBundleState?.Manifest.variant === "electron";

// Static route-prefix → tier table: `_RouteTier.ts` would otherwise build it
// from `ChannelRouteTier` + the resolved route tiers at module load.
const BakedRouteTier: Record<string, string> = Object.fromEntries(
	Object.entries(ChannelRouteTier).map(([Prefix, Capability]) => [
		Prefix,

		BakedRoute.Tiers[Capability] ?? "Mountain",
	]),
);

// Static route-prefix set for `IPC/ChannelRoute.ts`: the generated `Channel`
// registry is otherwise walked at module load just to collect these prefixes.
const BakedRoutePrefixes = [
	...new Set(
		Object.values(Channel).map((Wire) => Wire.slice(0, Wire.indexOf(":"))),
	),
];

const PageKeys = [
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

const PageDefines: Record<string, string> = Object.fromEntries(
	PageKeys.map((Key) => [
		`__LAND_PAGE_${Key.toUpperCase().replace(/[^A-Z0-9]/g, "_")}__`,

		JSON.stringify(BakedPages.includes(Key)),
	]),
);

// PlayForm plugins load by a runtime specifier: a static `import("@playform/...")`
// is followed by Vite's config bundler into the plugin package's TypeScript
// source, where rolldown reads the package's `tsconfig.json`
// (`extends: "playform base tsconfig"`, unresolvable from the plugin package)
// and fails config load with `Tsconfig not found playform base tsconfig`.
// Node resolves the published `Target/Function/Integration.js` at runtime.
const Plugin = (Name: string): Promise<any> => import(/* @vite-ignore */ Name);

// -----------------------------------------------------------------------------
// BUNDLED-WORKBENCH INPUTS
// -----------------------------------------------------------------------------
// Read by the release-*-bundled / debug-*-bundled profiles in
// `Maintain Build`. The `Pack` env var is a
// space-separated list of workbench variants. Each variant maps to a
// Rollup input entry pointing at its `Source/Workbench/Bundled/<Variant>/
// Entry.ts`, which in turn `await import()`s the matching VS Code
// workbench module. Vite's native pipeline handles CSS extraction,
// chunk dedup, and tree-shake. Bundled output lands under
// `Sky/Target/Static/Bundled/<Variant>/workbench-[hash].js`. The
// `Static/Application/` tree is mapped from Rest's Target at package time.
//
// When `Pack` is empty (every other profile), the bundled-input map is
// empty and the `vs/**` external rules below stay in effect - existing
// builds are byte-for-byte identical.
// -----------------------------------------------------------------------------
const BundledVariants = Object.keys(BundledPages) as BundledVariant[];

type BundledVariant = keyof typeof BundledPages;

// Pack resolution consumes the Route record through `Shell/RouteShell`: an
// explicit `Pack` wins (unknown pack names are refused, naming the known
// packs), else `LandRoute` (a Wind route id or preset) derives the packs from
// its route shape (`PackForRoute`: electron / browser / workbench), else no
// bundled tree. An explicit `Variant` is canonicalised/validated here too so an
// unknown variant fails before any page is built.
const RequestedPack = RestBundleState ? [] : PackList();

const UnknownPack = RequestedPack.filter(
	(Name) => !(BundledVariants as readonly string[]).includes(Name),
);

if (!RestBundleState && UnknownPack.length > 0) {
	throw new Error(
		`Unknown Pack "${UnknownPack.join(", ")}". Known packs: ${BundledVariants.join(", ")}`,
	);
}

const ExplicitVariant = (ReadEnvironmentText("Variant") ?? "").trim();

if (ExplicitVariant) {
	Canonical(ExplicitVariant);
}

const LandRoute = (ReadEnvironmentText("LandRoute") ?? "").trim();

const DerivedPack =
	!RestBundleState && RequestedPack.length === 0 && LandRoute
		? PackForRoute(LandRoute)
		: [];

const BundledList = RestBundleState
	? []
	: (RequestedPack.length > 0 ? RequestedPack : DerivedPack).filter(
			(Name): Name is BundledVariant =>
				(BundledVariants as readonly string[]).includes(Name),
		);

const BundledOutputDir = "Static/Bundled";

const BundledActive = BundledList.length > 0;

// Astro 7 wraps `vite.build.rollupOptions.external` into an array whose
// elements must be `string | RegExp`, so the predicate form arrives at
// rolldown as `external[0]` and is rejected ("Expected (string | RegExp) but
// received Function"). The predicate is therefore spelled as its equivalent
// array: a bare string matches the id exactly, a RegExp tests it.
const External: (string | RegExp)[] = BundledActive
	? ["vscode"]
	: [
			"monaco-editor",

			"@microsoft/1ds-post-js",

			"@microsoft/1ds-core-js",

			"@microsoft/1ds-signalr-js",

			"vscode",

			/^@codeeditorland\/rest\//,

			/^monaco-editor\//,

			/^\/vs\//,

			/^vs\//,

			/^@codeeditorland\/rest\/Target\/Microsoft\/VSCode\/vs\//,

			/\/base\/common\//,

			/\/base\/browser\//,

			/\/base\/node\//,

			/\/platform\//,

			/\/workbench\//,

			/\/@codeeditorland\/rest\/Target\/Microsoft\/VSCode\/vs\//,

			/\\@codeeditorland\\rest\\Target\\Microsoft\\VSCode\\vs\\/,
		];

const BundledInputs: Record<string, string> = {};

for (const Variant of BundledList) {
	const Pascal = Variant[0]!.toUpperCase() + Variant.slice(1);

	BundledInputs[`Bundled/${Pascal}/workbench`] = resolve(
		process.cwd(),

		`Source/Workbench/Bundled/${Pascal}/Entry.ts`,
	);
}

if (BundledActive) {
	console.log(
		`[Sky/Bundled] Active variants: ${BundledList.join(", ")} -> ${BundledOutputDir}/`,
	);
}

if (RestBundleState) {
	console.log(
		`[Sky/RestBundle] Manifest mode: variant=${RestBundleState.Manifest.variant} mode=${RestBundleState.Manifest.mode} entry=${RestBundleState.Runtime.EntryURL}`,
	);
}

// -----------------------------------------------------------------------------
// ASTRO CONFIGURATION
// -----------------------------------------------------------------------------
export default defineConfig({
	build: {
		concurrency: 9999,
	},

	compressHTML: !On,

	experimental: {
		clientPrerender: false,

		contentIntellisense: false,
	},

	integrations: [
		!On ? (await Plugin("@playform/inline")).default({ Logger: 1 }) : null,

		!On
			? (await Plugin("@playform/compress")).default({ Logger: 1 })
			: null,

		// PERF-23: Astro `prefetch` is off and no `<link rel="modulepreload">`
		// hints are emitted, so the workbench boot chain (Preload → Bootstrap →
		// Workbench → SkyBridge plus their static
		// deps) is discovered one module-graph level at a time. Chunk
		// filenames are hashed, so the hints are derived from the BUILT
		// output instead of hardcoded names: for each workbench page, parse
		// its `/_astro/*.js` entry scripts, collect their level-0 dynamic
		// imports (the unconditional `await import()` boot chain in
		// Layout.astro) plus all transitive STATIC imports, and inject one
		// modulepreload link per chunk into the page <head>. Deeper dynamic
		// imports are deliberately excluded - they may be conditional
		// (sky-debug / telemetry / bundled-workbench megachunks).
		//
		{
			hooks: {
				"astro:build:done": async ({ dir }) => {
					const TargetDir = fileURLToPath(dir);

					// Manifest mode: verify every declared file (bytes + sha256)
					// and copy it to `<TargetDir>/RestBundle/<variant>/`. The
					// mount is outside `Static/`, which Mountain's frontend
					// materializer rebuilds from Rest's tree.
					if (RestBundleState) {
						CopyRestBundle(RestBundleState, TargetDir);
					}

					const Pages = [
						"index.html",

						join("Electron", "index.html"),

						join("Mountain", "index.html"),
					];

					const MaxPreloadLinks = 40;

					// Only Sky's own `_astro` chunks are preloaded; the Rest bundle
					// entry/chunks are runtime URLs under `/RestBundle/` and must
					// never enter the preload walker.
					const IsSkyChunk = (Path: string): boolean =>
						Path.startsWith("_astro/") &&
						!Path.includes("RestBundle") &&
						!Path.includes("..") &&
						!Path.includes("://");

					const ReadChunk = async (RelativePath: string) => {
						if (!IsSkyChunk(RelativePath)) return null;

						try {
							return await readFile(
								join(TargetDir, RelativePath),

								"utf8",
							);
						} catch {
							return null;
						}
					};

					// Extract dep chunk paths (normalized to `_astro/<file>`)
					// from a built chunk's text: Vite's `__vite__mapDeps`
					// literal array, static sibling imports, and (for page
					// entries only) literal dynamic imports.
					const CollectDeps = (
						Code: string,

						IncludeDynamic: boolean,
					): string[] => {
						const Found = new globalThis.Set<string>();

						for (const Match of Code.matchAll(
							/m\.f=\[([^\]]*)\]/g,
						)) {
							for (const Dep of Match[1]!.matchAll(
								/"([^"]+\.js)"/g,
							)) {
								const Path = Dep[1]!;

								if (IsSkyChunk(Path)) Found.add(Path);
							}
						}

						for (const Match of Code.matchAll(
							/from\s*['"](\.\/[^'"]+\.js)['"]/g,
						)) {
							const Path = `_astro/${Match[1]!.slice(2)}`;

							if (IsSkyChunk(Path)) Found.add(Path);
						}

						for (const Match of Code.matchAll(
							/import\s*['"](\.\/[^'"]+\.js)['"]/g,
						)) {
							const Path = `_astro/${Match[1]!.slice(2)}`;

							if (IsSkyChunk(Path)) Found.add(Path);
						}

						if (IncludeDynamic) {
							for (const Match of Code.matchAll(
								/import\(['"](\.\/[^'"]+\.js)['"]\)/g,
							)) {
								const Path = `_astro/${Match[1]!.slice(2)}`;

								if (IsSkyChunk(Path)) Found.add(Path);
							}
						}

						return [...Found];
					};

					for (const Page of Pages) {
						const PagePath = join(TargetDir, Page);

						if (!existsSync(PagePath)) {
							continue;
						}

						let HTMLString = await readFile(PagePath, "utf8");

						// Idempotence guard for repeated build:done runs.
						if (HTMLString.includes('rel="modulepreload"')) {
							continue;
						}

						const Entries = [
							...HTMLString.matchAll(
								/<script type="module" src="\/(_astro\/[^"?]+\.js)"/g,
							),
						].map((Match) => Match[1]!);

						if (Entries.length === 0) {
							continue;
						}

						const Preload = new globalThis.Set<string>();

						const Visited = new globalThis.Set<string>(Entries);

						const Queue: { Path: string; Dynamic: boolean }[] =
							Entries.map((Entry) => ({
								Dynamic: true,

								Path: Entry,
							}));

						while (
							Queue.length > 0 &&
							Preload.size < MaxPreloadLinks
						) {
							const Next = Queue.shift();

							if (!Next) {
								break;
							}

							const Code = await ReadChunk(Next.Path);

							if (Code === null) {
								continue;
							}

							for (const Dep of CollectDeps(
								Code,

								Next.Dynamic,
							)) {
								if (Preload.size >= MaxPreloadLinks) {
									break;
								}

								if (!Visited.has(Dep)) {
									Visited.add(Dep);

									Preload.add(Dep);

									Queue.push({
										Dynamic: false,

										Path: Dep,
									});
								}
							}
						}

						if (Preload.size === 0) {
							continue;
						}

						HTMLString = HTMLString.replace(
							"</head>",

							`${[...Preload]
								.map(
									(Dep) =>
										`<link rel="modulepreload" href="/${Dep}" />`,
								)
								.join("")}</head>`,
						);

						await writeFile(PagePath, HTMLString, "utf8");

						console.log(
							`[InjectModulePreload] ${Page}: injected ${Preload.size} modulepreload hint(s).`,
						);
					}
				},
			},
			name: "InjectModulePreload",
		},
	],

	outDir: "./Target",

	output: "static",

	prefetch: false,

	publicDir: "./Public",

	server: {
		host: Host,

		port: 9999,
	},

	site: Host,

	srcDir: "./Source",

	vite: {
		// Persistent Vite/Rolldown dependency cache. `.turbo` is the
		// per-package ignored tool directory and is excluded from Maintain's
		// frontend fingerprint, so cache churn neither invalidates the stage
		// key nor is lost when Maintain swaps the staged Target tree.
		cacheDir: "./.turbo/vite",

		build: {
			// Never inline assets as `data:` URLs. Rest's CSS-import
			// strip (`Strip::CSS`) rewrites
			// `import "./foo.css"` into a `_LOAD_CSS_WORKER(new URL(
			// "./foo.css", import.meta.url).pathname)` call. Vite would
			// recognise the `new URL(literal, import.meta.url)` pattern
			// and inline small assets as `data:text/css;base64,...` URLs,
			// then the runtime call would strip the `data:` scheme and
			// fail. Keeping `assetsInlineLimit: 0` defensively.
			assetsInlineLimit: 0,
			// Fold every CSS module into one bundled file (per entry).
			// Default Vite behaviour code-splits CSS per dynamic import,
			// emitting ~75+ individual `_astro/*.css` chunks. With
			// `cssCodeSplit: false` Vite concatenates all CSS reachable
			// from the bundled workbench entry into a single hashed
			// `*.css` file the runtime loads once.
			cssCodeSplit: false,
			cssMinify: false,
			// Sourcemaps: sibling .map files in dev (On=true) for WKWebView
			// DevTools usability; disabled in prod to avoid shipping
			// 3x-larger bundle artifacts. Deliberately `true` and NOT
			// "hidden": the `//# sourceMappingURL=` comment is what lets
			// DevTools discover the sibling map through the land:// static
			// server (which serves .map files); only the vscode-file://
			// handler 204s .map requests, and that tree is built by esbuild,
			// not this pipeline.
			manifest: false,
			minify: On || BundledActive ? false : "terser",
			// Minify Sky's own chunks in production with the terser config
			// below (dev stays readable). Bundled profiles skip minify: in
			// bundled mode the VS Code workbench itself is part of this
			// Rollup graph (a ~44 MB chunk), so terser would add prohibitive
			// build time and `drop_console` would strip VS Code's own
			// Non-bundled builds keep `vs/**` external (see the `External`
			// array above), so only Sky-authored chunks are touched.
			rollupOptions: {
				// Persistent Rolldown scan cache for resolve/load/transform
				// results. Native Vite plugins opt in with `cache: true`; Sky's
				// own BundledEntryStubInactive hooks opt in below only because
				// they are pure functions of the specifier/importer and the
				// build-time BundledList. A module that passes through a
				// non-cacheable JS/Astro hook is simply not saved: Astro's
				// .astro compile, Vite's CSS/asset/HTML/worker hooks, the
				// server-side astro:vite-plugin-env transform for private env,
				// and import.meta.glob modules remain non-cacheable.
				// `assumeCacheableHooks` is never set. The options hash covers
				// defines, inputs and resolver options; buildDependencies covers
				// the config, tsconfig, lockfile and pinned Astro patch that
				// shape plugin options and hooks.
				experimental: {
					cache: {
						dir: "./.turbo/rolldown",
						maxAge: 7 * 24 * 60 * 60 * 1000,
						buildDependencies: [
							"astro.config.ts",
							"package.json",
							"tsconfig.json",
							"tsconfig.check.json",
							"../../pnpm-lock.yaml",
							"../../pnpm-workspace.yaml",
							"../../patches/astro@7.5.3.patch",
						],
					},
				},
				// Bundled-workbench Rollup inputs. When `Pack`
				// is empty this map is empty and Astro's auto-generated page
				// inputs are used unchanged.
				...(BundledActive ? { input: BundledInputs } : {}),
				treeshake: {
					// Preserve all side effects in the worker package so Register.js
					// SW registration code is not eliminated by Rollup.
					//
					// VS Code's modules (under `@codeeditorland/rest/Target/
					// Microsoft/VSCode/`) are FULL of side-effect static
					// initialisers - class-static event emitters
					// (`_onWillInstantiateEditorPane = new Emitter(...)`),
					// global registries (`Registry.add(...)`), DI singleton
					// registrations (`registerSingleton(...)`). Rollup's
					// default `"no-external"` is too aggressive: it can
					// prune imports that look unused statically but whose
					// side-effect init populates a registry the workbench
					// depends on at runtime. Mark every VS Code module as
					// having side effects so Rollup preserves the init
					// order verbatim.
					moduleSideEffects: (ID: string) => {
						// Module IDs arrive in several shapes for the same
						// file. `resolve.preserveSymlinks` is false, so Vite
						// follows the workspace symlink
						// (`node_modules/@codeeditorland/rest` -> `Element/
						// Rest`) and hands Rollup an absolute disk path such as
						// `.../Element/Rest/Target/Microsoft/VSCode/out/...`
						// instead of the authored `@codeeditorland/rest/...`
						// specifier. Windows adds backslashes and casing that
						// need not match the specifier. Fold slashes and case
						// once here so every branch below matches the same
						// module on Windows, macOS and Linux.
						const NormalisedID = ID.replace(
							/\\/g,

							"/",
						).toLowerCase();

						if (
							NormalisedID.includes("@codeeditorland/worker") ||
							NormalisedID.includes("element/worker")
						) {
							return true;
						}

						// VS Code's contribution-point side-effect imports
						// (`extensions.contribution`, `scm.contribution`,
						// `files.contribution`, every `*.viewlet.js` ...) are
						// the entire registration mechanism for the workbench
						// view containers. Rollup's `"no-external"` default
						// drops imports whose only purpose is the side-
						// effect, leaving the bundle without an Extensions
						// view, an SCM view, an Explorer view - the whole
						// Activity Bar comes up empty even though
						// `extensions:getInstalled` returns 113 entries.
						//
						// The same mechanism registers the browser services:
						// `workbench.web.main.js` side-effect-imports ~25
						// modules whose only top-level statement is
						// `registerSingleton(...)` (BrowserLifecycleService,
						// BrowserHostService, LocaleService, ...). Pruning
						// them leaves `Workbench.initServices` throwing
						// `[invokeFunction] unknown service 'lifecycleService'`
						// before the workbench ever mounts.
						//
						// Match both shapes Rollup can hand us, after folding
						// slashes and case (see NormalisedID above):
						//   - resolved disk path, the real workspace symlink
						//     target: `.../Element/Rest/Target/Microsoft/
						//     VSCode/...` -> `.../rest/target/microsoft/
						//     vscode/...`
						//   - authored package spec: `@codeeditorland/rest/
						//     Target/Microsoft/VSCode/...`
						if (BundledActive) {
							if (
								NormalisedID.includes(
									"@codeeditorland/rest/target/microsoft/vscode/",
								) ||
								NormalisedID.includes(
									"/rest/target/microsoft/vscode/",
								)
							) {
								return true;
							}
						}

						// Rolldown requires this predicate to answer with a
						// boolean, so Rollup's `"no-external"` default is
						// spelled `false` here. The two agree for this graph:
						// nothing outside the bundle imports a module inside
						// it, which is the only case where they differ.
						return false;
					},
				},
				external: External,
				output: {
					// Preserve dynamic URL imports in VSCode worker files
					hoistTransitiveImports: false,

					// S1 - non-bundled code-split.
					//
					// For the non-bundled profile (debug-electron etc.) `vs/**`
					// is entirely external, so the chunk Vite emits for Sky's
					// own module graph can be enormous (Effect-TS runtime, Wind
					// service layer, SkyBridge, telemetry all concatenated into
					// one `partsSplash.*.js`). `manualChunks` breaks it into
					// smaller pieces the browser preloader can fetch in parallel
					// and V8 can parse on separate threads:
					//
					//   effect-rt      - Effect-TS runtime (~800 KB)
					//   sky-telemetry  - OTLP bridge (never on the
					//                    synchronous paint path)
					//   sky-debug      - SmokeTest / diagnostic harness
					//
					// The bundled tree MUST NOT have manualChunks: the bundled
					// workbench.js loader's auto-split boundary (workbench.js →
					// workbench.desktop.main.js) is REQUIRED for correct
					// initialisation order. Any forced merge would re-introduce
					// the "isElectron mode-detection at module-init" bug that
					// breaks the FS provider chain.
					...(!BundledActive
						? {
								manualChunks: (id: string) => {
									const N = id.replace(/\\/g, "/");

									// Effect-TS runtime (heavy, rarely changes)
									if (
										N.includes("/node_modules/effect/") ||
										N.includes("/node_modules/@effect/")
									) {
										return "effect-rt";
									}

									// OTLP telemetry (never on critical path)
									if (
										N.includes("/Telemetry/") ||
										N.includes("OTLPBridge")
									) {
										return "sky-telemetry";
									}

									// Smoke-test / debug harness (debug builds only)
									if (
										N.includes("/SmokeTest/") ||
										N.includes("/Function/Debug")
									) {
										return "sky-debug";
									}
								},
							}
						: {}),

					// Route bundled entries to `${BundledOutputDir}/<Variant>/
					// workbench-[hash].js`; everything else keeps the existing
					// `app.js` / `[name]-[hash].js` shape.
					entryFileNames: (chunkInfo) => {
						if (
							chunkInfo.name &&
							chunkInfo.name.startsWith("Bundled/")
						) {
							return `${BundledOutputDir}/${chunkInfo.name.replace(
								/^Bundled\//,

								"",
							)}-[hash].js`;
						}

						if (chunkInfo.name === "entry") return "app.js";

						return chunkInfo.name
							? `${chunkInfo.name}-[hash].js`
							: `app-[hash].js`;
					},

					// Route bundled-tree chunk + asset siblings (CSS, etc.)
					// alongside their entry under `${BundledOutputDir}/`. Vite
					// emits CSS produced from `import "./foo.css"` as assets;
					// keep them next to the entry that pulls them in.
					chunkFileNames: (chunkInfo) => {
						if (
							chunkInfo.name &&
							chunkInfo.name.startsWith("Bundled/")
						) {
							return `${BundledOutputDir}/${chunkInfo.name.replace(
								/^Bundled\//,

								"",
							)}-[hash].js`;
						}

						return "_astro/[name]-[hash].js";
					},

					assetFileNames: (assetInfo) => {
						const Name = assetInfo.name ?? "";

						if (
							BundledActive &&
							(Name.endsWith(".css") || Name.endsWith(".woff2"))
						) {
							return `${BundledOutputDir}/[name]-[hash][extname]`;
						}

						return "_astro/[name]-[hash][extname]";
					},
				},
			},
			sourcemap: On ? true : false,

			terserOptions: On
				? {
						compress: false,

						ecma: 2020,

						enclose: false,

						format: {
							ascii_only: false,

							braces: false,

							comments: false,

							ecma: 2020,

							ie8: false,

							indent_level: 4,

							indent_start: 0,

							inline_script: false,

							keep_numbers: true,

							keep_quoted_props: true,

							max_line_len: 80,

							preamble: "",

							preserve_annotations: true,

							quote_keys: false,

							quote_style: 3,

							safari10: true,

							semicolons: true,

							shebang: false,

							shorthand: false,

							webkit: true,

							wrap_func_args: true,

							wrap_iife: true,
						},

						ie8: true,

						keep_classnames: true,

						keep_fnames: true,

						mangle: false,

						module: true,

						sourceMap: true,

						toplevel: true,
					}
				: {
						compress: {
							drop_console: true,

							drop_debugger: true,

							passes: 3,

							pure_funcs: [],
						},

						ecma: 2020,

						enclose: false,

						format: {
							ascii_only: false,

							braces: false,

							comments: false,

							ecma: 2020,

							ie8: false,

							indent_level: 0,

							indent_start: 0,

							inline_script: false,

							keep_numbers: false,

							keep_quoted_props: false,

							max_line_len: false,

							preamble: "",

							preserve_annotations: false,

							quote_keys: false,

							quote_style: 3,

							safari10: false,

							semicolons: false,

							shebang: true,

							shorthand: true,

							webkit: true,

							wrap_func_args: true,

							wrap_iife: true,
						},

						ie8: false,

						keep_classnames: false,

						keep_fnames: false,

						mangle: false,

						maxWorkers: 12,

						module: true,

						nameCache: {},

						parse: {
							bare_returns: true,

							html5_comments: false,

							shebang: true,
						},

						safari10: false,

						sourceMap: false,

						toplevel: true,
					},
		},

		clearScreen: false,

		css: {
			devSourcemap: On,

			transformer: "postcss",
		},

		// Compile-time vocabulary: `ResolveDefines` (the Rust define table) plus
		// the build-resolved Wind route (`__LAND_ROUTE__`, `__LandTier_*__`),
		// the resolved Tier table (`import.meta.env.Tier<Capability>`), the
		// precomputed route-prefix tables and the shell/workbench/page
		// selection defines. Every value is a literal so Vite folds the
		// corresponding runtime branches and tree-shakes the dead ones.
		//
		// Atom N2: additionally mirror `Render` so Sky's
		// Electron/BrowserProxy bootstrap can drop the Wind import chain
		// entirely when the flag is false. Defaults to `"true"` so the
		// Wind layer loads for every profile that doesn't opt out.
		define: {
			// Worker's tree is compiled by Rest, which has no `--define` (see
			// `Element/Worker/Source/prepublishOnly.sh`), so its two injected
			// identifiers survive into `Worker/Target` and this bundler is what
			// finally resolves them. Without these, any page chunk that imports
			// Worker's CSS loader throws `ReferenceError: Can't find variable:
			// __INCREMENT__` while the module graph evaluates, and the
			// workbench never boots.
			//
			// The shared vocabulary (`__DEV__`, `__INCREMENT__`, the telemetry
			// and diagnostic keys) is generated from
			// `Common/.../Build/Define.rs` (`ResolveDefines`) - the same table
			// Wind's `TargetConfig` and Cocoon read.
			...ResolveDefines(ReadEnvironment()),
			// The build-resolved Wind route record: a static literal in the
			// client bundle, so `WindRoute.ts` never calls `ResolveRoute()` at
			// runtime and the resolver tables are dead-code eliminated.
			__LAND_ROUTE__: JSON.stringify(BakedRoute),
			// The renderer bridge kind selected by `BakedRoute`. With the literal
			// present, `SelectBakedRendererBridge` folds to the one matching
			// factory and the other two factories (plus their transport imports)
			// become unreachable; absent in tests/unbundled imports, the selector
			// falls back to the runtime `SelectRendererBridge`.
			__LAND_RENDERER_BRIDGE__: JSON.stringify(BakedRendererBridge),
			// Direct shim-level define for Wind's `Shim/Gate/Level.ts` and
			// `ShimLevelOf`; `None` folds `IsEnabled` to false and removes
			// the shim modules from the bundle.
			__LandTier_Shim__: JSON.stringify(BakedTierShim),
			// Build-time shell/workbench/page selection. Pages and Shell
			// layouts compare these literals so only the active variant's
			// module graph (and its scripts) enters Rollup.
			__LAND_SHELL__: JSON.stringify(BakedRoute.Shell),

			__LAND_TAURI__: JSON.stringify(BakedRoute.Shell === "Tauri"),

			// Wind's preload/Install sets `__LAND_EXTHOST_NATIVE_RPC__ = true` on
			// `globalThis` at runtime after it installs the native Cocoon-backed
			// extension-host RPC. When no emitted page loads that preload the
			// flag can never be true, so bake `false` and let the bridge
			// installers fold their native-RPC guards (and drop the legacy-shim
			// branches). Tauri/Electron/BrowserProxy pages omit the define and
			// keep the runtime read in `Bridge/NativeExtensionHostRPC.ts`.
			...(NativeRPCPossible
				? {}
				: {
						__LAND_EXTHOST_NATIVE_RPC__: JSON.stringify(false),
					}),

			__LAND_BUNDLE__: JSON.stringify(BakedBundle),

			__LAND_WORKBENCH_TYPE__: JSON.stringify(BakedWorkbenchType),

			__LAND_BUNDLED_VARIANT__: JSON.stringify(BakedBundledVariant),

			__LAND_REST_BUNDLE__: JSON.stringify(RestBundleState !== null),

			...PageDefines,
			// Per-capability tier literals for Wind's `_TierIPC`/`_TierWebSocket`
			// (`__LandTier_<Capability>__` matches the token vocabulary Cocoon's
			// `CocoonTierDefine` uses) and the precomputed prefix → tier table
			// for `_RouteTier.ts`. `Shim` is emitted above as
			// `__LandTier_Shim__`; absent/empty values keep the runtime fallback.
			...Object.fromEntries(
				Object.entries(BakedRoute.Tiers)
					.filter(
						([Capability, Value]) =>
							Capability !== "Shim" &&
							typeof Value === "string" &&
							Value.length > 0,
					)
					.map(([Capability, Value]) => [
						`__LandTier_${Capability}__`,

						JSON.stringify(Value),
					]),
			),

			__LAND_ROUTE_TIER__: JSON.stringify(BakedRouteTier),

			// Complete prefix → tier dispatch table, Mountain-owned pins included.
			// Wind's `_ResolveTierForRoute.ts` reads it directly so the per-call
			// pin check and `_RouteTier` projection fold away; the generated
			// helper is the same projection the knowledge DCE plan records.
			__LAND_ROUTE_DISPATCH__: JSON.stringify(
				RouteDispatchOf(BakedRoute.Tiers),
			),

			__LAND_ROUTE_PREFIXES__: JSON.stringify(BakedRoutePrefixes),
			// Manifest mode: the manifest runtime URLs are baked as literals so
			// `Workbench/Manifest.astro` can build the entry URL at runtime
			// without Vite/Rollup resolving it. Modules mode keeps inert
			// defaults so the component chunk never references undefined ids.
			__LAND_REST_BUNDLE_BASE__: JSON.stringify(
				RestBundleState?.Runtime.Base ?? "/RestBundle/",
			),

			__LAND_REST_BUNDLE_ENTRY__: JSON.stringify(
				RestBundleState?.Runtime.Entry ?? "",
			),

			__LAND_REST_BUNDLE_FILE_ROOT__: JSON.stringify(
				RestBundleState?.Runtime.VSCodeFileRoot ??
					"/Static/Application/",
			),

			__LAND_REST_BUNDLE_VARIANT__: JSON.stringify(
				RestBundleState?.Manifest.variant ?? "",
			),
			// Tier:*:Resolution 🟢 Primary - bake the RESOLVED tier table
			// (`BakedRoute.Tiers`: generated defaults merged with `Tier*` env
			// values and overlay deltas) as `import.meta.env.Tier<Capability>`
			// literals. Wind's Utility/Tier.ts reads `import.meta.env.TierX`
			// directly, so every `Pick` folds to its literal and production
			// bundles carry no runtime tier deduction. The key set is the
			// static `Tier` table, not a scan of `process.env`; dev-only
			// `globalThis.__LandTiers` injection stays gated by `__DEV__` in
			// Utility/Tier.ts.
			...Object.fromEntries(
				Object.entries(BakedRoute.Tiers).map(([Capability, Value]) => [
					`import.meta.env.Tier${Capability}`,

					JSON.stringify(Value),
				]),
			),
		},

		optimizeDeps: {
			...(On
				? {
						exclude: Link,
					}
				: {}),
		},

		plugins: [
			// Top-level await is left to the bundler. WKWebView (Tauri/macOS)
			// supports it natively, and `vite-plugin-top-level-await` - the only
			// consumer of SWC in this tree - calls `@swc/core`'s `printSync`
			// with an AST the installed compiler no longer accepts
			// ("missing field `type`"). Retiring it keeps SWC out of the build
			// instead of pinning a second compiler to satisfy one plugin.

			// Modules-mode bundles take the compiled Rest tree as native ESM.
			// Rest's `Strip::CSS` turns a side-effect `import "./x.css"` into
			// `new URL("./x.css", import.meta.url)`; Vite/Rolldown emits that
			// stylesheet as a raw asset and does not rebase the relative
			// `url(...)` references inside it. `_astro/codicon.<hash>.css` then
			// still points at `./codicon.ttf`, the file is absent from `_astro`,
			// and the app's SPA fallback answers the font request with
			// index.html (OTS/decode errors, missing icon glyphs). Resolve each
			// relative `url(...)` against the stylesheet it came from in the
			// Rest output tree and rewrite it to the `/Static/Application/...`
			// URL that tree is served under.
			...(BundledActive
				? [
						{
							name: "RebaseBundledStylesheetURLs",
							enforce: "post",
							async generateBundle(
								_Options: unknown,

								Bundle: Record<string, any>,
							) {
								const RestOut = resolve(
									process.cwd(),

									"../Rest/Target/Microsoft/VSCode/out",
								);

								const Root = RestOut.replace(/\\/g, "/");

								/** Stylesheet directories per original basename. */
								const Index = new Map<string, string[]>();

								const Directories = (
									BaseName: string,
								): string[] => {
									const Cached = Index.get(BaseName);

									if (Cached) return Cached;

									const Found: string[] = [];

									const Stack = [join(RestOut, "vs")];

									while (Stack.length > 0) {
										const Current = Stack.pop()!;

										let Entries: Array<{
											name: string;

											isDirectory(): boolean;
										}>;

										try {
											Entries = readdirSync(Current, {
												withFileTypes: true,
											});
										} catch {
											continue;
										}

										for (const Entry of Entries) {
											const Full = join(
												Current,

												Entry.name,
											);

											if (Entry.isDirectory())
												Stack.push(Full);
											else if (Entry.name === BaseName)
												Found.push(Current);
										}
									}

									Index.set(BaseName, Found);

									return Found;
								};

								for (const Each of Object.values(Bundle)) {
									if (
										!Each ||
										Each.type !== "asset" ||
										typeof Each.fileName !== "string" ||
										!Each.fileName.endsWith(".css")
									)
										continue;

									const CSS =
										typeof Each.source === "string"
											? Each.source
											: Buffer.from(Each.source).toString(
													"utf8",
												);

									if (!/url\(\s*["']?\.{1,2}\//.test(CSS))
										continue;

									const BaseName = Each.fileName
										.replace(/\\/g, "/")
										.split("/")
										.pop()!
										.replace(
											/\.[A-Za-z0-9_-]{8}\.css$/,

											".css",
										);

									let Changed = CSS;

									for (const Match of CSS.matchAll(
										/url\(\s*(["']?)(\.{1,2}\/[^"')]+)\1\s*\)/g,
									)) {
										const Relative = Match[2]!;

										const Directory = Directories(
											BaseName,
										).find((Candidate) =>
											existsSync(
												resolve(Candidate, Relative),
											),
										);

										if (!Directory) continue;

										const Target = resolve(
											Directory,

											Relative,
										).replace(
											/\\/g,

											"/",
										);

										if (!Target.startsWith(`${Root}/`))
											continue;

										const Served = `/Static/Application/${Target.slice(Root.length + 1)}`;

										Changed = Changed.split(Match[0]!).join(
											`url("${Served}")`,
										);
									}

									if (Changed !== CSS) Each.source = Changed;
								}
							},
						},
					]
				: []),

			// Short-circuit Rollup's walk into Bundled/<Variant> module
			// graphs the active `Pack` does not select.
			//
			// Each `Workbench/Bundled/<Variant>/Layout.astro` carries a
			// `<script>` block whose static `await import("./Entry.js")`
			// pulls a VS Code workbench entry from `@codeeditorland/rest`.
			// Rollup follows literal-string `await import()` to build a
			// chunk regardless of any surrounding runtime conditional, so
			// even pages we never render pull every variant's Entry into
			// the module graph - at which point the Browser variant's
			// `vs/code/browser/workbench/workbench.js` walks into the
			// gulp-only `workbench.web.main.internal.js`, the Electron
			// variant's `workbench.js` walks into `workbench.desktop.main.js`
			// (whose StaticToDynamicImport-rewritten body is then 3000+
			// literal-string `await import()`s into excluded paths), and
			// the release `out-build/` tree (mangled, telemetry-
			// stripped) cannot satisfy the unmangled gulp-only imports.
			//
			// `resolveId` rewrites the inactive Layout's `./Entry.js`
			// import to a virtual module that `load` answers with an empty
			// `export default {};`. Rollup never opens the real Entry.ts,
			// has nothing to follow, and emits a trivial chunk for the
			// inactive route. The active variant's real Entry is left
			// untouched and bundled normally through `BundledInputs`.
			// Operating at `resolveId` (with `enforce: "pre"`) guarantees
			// every downstream plugin - Astro's TS loader, OXC mangler -
			// sees the virtual ID instead of the on-disk file, regardless
			// of which Vite phase (SSR / client) is processing the page.
			{
				name: "BundledEntryStubInactive",
				enforce: "pre",
				// Both hooks are pure functions of their arguments and the
				// build-time BundledList, and each filter narrows the hook to
				// the specifiers/ids its handler can act on. They opt into
				// Rolldown's persistent cache explicitly (`cache: true`); no
				// `assumeCacheableHooks` is used. The cache key covers
				// BundledList through options, inputs and buildDependencies.
				resolveId: {
					cache: true,
					filter: { id: /\/Entry(?:\.(?:js|ts))?$/ },
					handler(Source: string, Importer: string | undefined) {
						if (!Importer) return null;

						if (
							!Source.endsWith("/Entry.js") &&
							!Source.endsWith("/Entry.ts") &&
							!Source.endsWith("/Entry") &&
							Source !== "./Entry.js" &&
							Source !== "./Entry.ts" &&
							Source !== "./Entry"
						) {
							return null;
						}

						const Match = Importer.replace(/\\/g, "/").match(
							/\/Workbench\/Bundled\/(\w+)\/Layout\.astro/,
						);

						if (!Match) return null;

						if (BundledList.includes(Match[1]!.toLowerCase())) {
							return null;
						}

						return `\0BundledEntryStub:${Match[1]!.toLowerCase()}`;
					},
				},
				load: {
					cache: true,
					filter: {
						id: /(?:^|\/)(?:\0BundledEntryStub:.*|Source\/Workbench\/Bundled\/\w+\/Entry\.(?:ts|js))$/,
					},
					handler(Identifier: string) {
						if (Identifier.startsWith("\0BundledEntryStub:")) {
							return "export default {};";
						}

						// Belt-and-suspenders: if Astro/Vite somehow resolves the
						// real Entry.ts path before our `resolveId` runs (e.g.,
						// through the page input map for a future profile, or a
						// hoisted-script virtual ID we did not anticipate), still
						// stub the file when its variant is inactive. The default
						// `resolveId` chain produces an absolute on-disk path so
						// the regex matches with or without a leading slash.
						const Match = Identifier.replace(/\\/g, "/").match(
							/(?:^|\/)Source\/Workbench\/Bundled\/(\w+)\/Entry\.(?:ts|js)$/,
						);

						if (!Match) return null;

						if (BundledList.includes(Match[1]!.toLowerCase())) {
							return null;
						}

						return "export default {};";
					},
				},
			},
		] as any,

		preview: {
			host: Host,
			port: 9999,
		},

		resolve: {
			alias: {
				"@codeeditorland/common/Generated": fileURLToPath(
					new URL("../Common/TypeScript/Generated", import.meta.url),
				),
				"@codeeditorland/common/Generated": fileURLToPath(
					new URL("../Common/TypeScript/Generated", import.meta.url),
				),
				// <workspace-topology:alias:begin> generated by Maintain WorkspaceTopology; do not edit
				"@codeeditorland/common/Target/Function": fileURLToPath(
					new URL("../Common/TypeScript/Function", import.meta.url),
				),
				"@codeeditorland/common/Generated": fileURLToPath(
					new URL("../Common/TypeScript/Generated", import.meta.url),
				),
				// <workspace-topology:alias:end>
			},

			preserveSymlinks: false,
		},

		server: {
			hmr: Host
				? {
						host: Host.replace("http://", "").replace(
							"https://",

							"",
						),

						port: 10000,

						protocol: "wss",
					}
				: false,

			host: Host,

			https: {
				cert: await readFile("./dev-server.pem", {
					encoding: "utf-8",
				}),

				key: await readFile("./dev-server-key.pem", {
					encoding: "utf-8",
				}),
			},

			// OTLP proxy - OTelBridge sends to /v1/traces (same-origin),
			// Vite forwards to the local Jaeger/OTel collector. No CORS.
			port: 9999,

			proxy: {
				"/v1/traces": {
					changeOrigin: true,

					target: "http://localhost:4318",
				},
			},

			strictPort: true,
		},
	},
}) as typeof defineConfig;
