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
