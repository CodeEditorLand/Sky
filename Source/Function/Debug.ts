/**
 * # Sky/Source/Function/Debug.ts: shared build-time constants and output validation for Sky
 *
 * @module Sky/Debug
 *
 * ## Contract
 *
 * - `On`: the Rust provider's `__DEV__` value when present, else `true` when
 *   `NODE_ENV === "development"` or `TAURI_ENV_DEBUG === "true"`.
 * - `Host`: the `HOST` env value, or `http://localhost:9999` in development, or `undefined`.
 * - `Link`: module ids excluded from Vite optimization (`@codeeditorland/rest`, its `vs` output, `monaco-editor`).
 * - `External`: VS Code telemetry dependencies marked external in Rollup.
 * - `Static`: static-asset copy rows for the `Public` directory.
 * - `validateVSCodeOutput() -> Promise<boolean>`: resolves whether Rest's `workbench.js` and `browser.js` exist under the package's `Target/Microsoft/VSCode/out`.
 *
 * ## Limits
 *
 * - `validateVSCodeOutput` checks only two paths; it does not verify the whole Rest tree.
 * - `Host` stays `undefined` outside development unless `HOST` is set.
 *
 * Because: the Rest tree path goes through `@codeeditorland/rest` so validation and bundling share one declaration of where it lives.
 */
import { join } from "node:path";

/** Re-export of the shared development/debug flag from `./Shared`. */
export { On } from "./Shared";

/** Working directory; the Sky package root when building. */
const cwd = process.cwd();

// Relative path from the Sky package root to the tree Rest produces.
//
// Resolved through `@codeeditorland/rest`, the same package
// `astro.config.ts` uses, so validation and bundling share one location.
const VSCodeOutputRelative =
	"../../node_modules/@codeeditorland/rest/Target/Microsoft/VSCode/out";

// Ensure forward slashes for glob patterns
const toGlob = (p: string) => p.split(/\\/).join("/");

/** Host for the site URL and dev server; `HOST` env or localhost in development. */
export const Host =
	process.env["HOST"] ??
	(process.env["NODE_ENV"] === "development"
		? "http://localhost:9999"
		: undefined);

/** Modules excluded from Vite optimization (`optimizeDeps.exclude`). */
export const Link = [
	"@codeeditorland/rest",

	"@codeeditorland/rest/Target/Microsoft/VSCode/out/vs",

	"monaco-editor",
];

/** VS Code telemetry modules marked external in Rollup so they are not bundled. */
export const External = [
	"monaco-editor",

	"@microsoft/1ds-post-js",

	"@microsoft/1ds-core-js",

	"@microsoft/1ds-signalr-js",
];

/** Static-asset copy rows for `Public`; the Rest tree is not copied. */
export const Static = [
	{
		dest: ".",

		options: {},

		src: toGlob(join(cwd, "Public")),
	},
];

/**
 * Check that Rest's compiled `workbench.js` and `browser.js` exist.
 * Returns `false` and logs the missing path when either is absent.
 */
export async function validateVSCodeOutput(): Promise<boolean> {
	try {
		const fs = await import("node:fs");

		const path = await import("node:path");

		// Compute the tree path from the package that produces it.
		const VSCodeOutput = path.join(cwd, VSCodeOutputRelative);

		const VSCodeVS = path.join(VSCodeOutput, "vs");

		// Check critical paths (use absolute paths)
		const workbenchPath = path.join(
			VSCodeVS,

			"code",

			"browser",

			"workbench",

			"workbench.js",
		);

		const basePath = path.join(VSCodeVS, "base", "browser", "browser.js");

		if (!fs.existsSync(workbenchPath)) {
			console.error(
				`[Sky] Missing VSCode workbench file: ${workbenchPath}`,
			);

			return false;
		}

		if (!fs.existsSync(basePath)) {
			console.error(`[Sky] Missing VSCode base file: ${basePath}`);

			return false;
		}

		return true;
	} catch (error) {
		console.error("[Sky] Error validating VSCode output:", error);

		return false;
	}
}
