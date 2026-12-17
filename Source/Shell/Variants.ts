// The variant names, in one place.
//
// `getStaticPaths` runs in its own module scope and cannot see a page's
// frontmatter variables - it can only see imports. So the names live here and
// both sides read them: the route decides which to emit, the page decides which
// component to render. One list, no drift.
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

export type Variant = (typeof Variants)[number];

// The variant this build is producing. `Variant` is the explicit name; when it
// is unset the profile's workbench flag is the answer (`Maintain Build` sets
// exactly one of Mountain/Electron/BrowserProxy/Browser), and when neither is
// set the page defaults to Browser - the same default `index.astro` renders.
// Without this, an unset `Variant` emitted every variant page on every build.
export function Active(): string {

	const Explicit = (process.env["Variant"] ?? "").trim();

	if (Explicit) {
		return Explicit;
	}

	if (process.env["Mountain"] === "true") {
		return "Mountain";
	}

	if (process.env["Electron"] === "true") {
		return "Electron";
	}

	if (process.env["BrowserProxy"] === "true") {
		return "BrowserProxy";
	}

	return "Browser";
}
