/**
 * # Sky/Source/Function/Debug/Function/ValidateVSCodeOutput.ts: checks Rest's compiled workbench files exist.
 *
 * @module Function/Debug/Function/ValidateVSCodeOutput
 */

import WorkingDirectory from "../Value/WorkingDirectory.js";

// Relative path from the Sky package root to the tree Rest produces.
//
// Resolved through `@codeeditorland/rest`, the same package
// `astro.config.ts` uses, so validation and bundling share one location.
const VSCodeOutputRelative =
	"../../node_modules/@codeeditorland/rest/Target/Microsoft/VSCode/out";

/**
 * Check that Rest's compiled `workbench.js` and `browser.js` exist.
 * Returns `false` and logs the missing path when either is absent.
 */
export default async (): Promise<boolean> => {

	try {
		const fs = await import("node:fs");

		const path = await import("node:path");

		// Compute the tree path from the package that produces it.
		const VSCodeOutput = path.join(
			WorkingDirectory,

			VSCodeOutputRelative,
		);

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
};
