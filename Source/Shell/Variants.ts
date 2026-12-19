/**
 * # Sky/Source/Shell/Variants.ts: the shell variant names and active-variant selection
 *
 * @module Sky/Shell/Variants
 *
 * ## Contract
 *
 * - `Variants`: the route variant names shared by `getStaticPaths` and the page renderer.
 * - `Variant`: union of the names in `Variants`.
 * - `Active() -> string`: returns the explicit `Variant` env value, else the profile flag (`Mountain`, `Electron`, `BrowserProxy`), else `Browser`.
 *
 * ## Limits
 *
 * - Does not validate an explicit `Variant` value against `Variants`.
 * - Does not emit routes; `getStaticPaths` consumes the names.
 *
 * Because: `getStaticPaths` runs in its own module scope and can only see imports, so the names live in one shared list.
 */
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

/**
 * Resolve the variant this build is producing: explicit `Variant` env, else the
 * profile's workbench flag (`Mountain`/`Electron`/`BrowserProxy`), else `Browser`.
 */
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
