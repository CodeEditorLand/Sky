// Path utilities
import { join } from "node:path";

// Re-export On from Shared
export { On } from "./Shared";

// Compute paths based on current working directory (Sky package root when building)
const cwd = process.cwd();

// Relative path from Sky package root to the tree Rest produced.
//
// This resolved through `@codeeditorland/output` - a component that no longer
// produces the tree - while `astro.config.ts` resolved the same tree through
// `@codeeditorland/rest`. Two declarations of one location: a build could pass
// validation against one and bundle from the other.
const VSCodeOutputRelative =
	"../../node_modules/@codeeditorland/rest/Target/Microsoft/VSCode/out";

// Ensure forward slashes for glob patterns
const toGlob = (p: string) => p.split(/\\/).join("/");

// Host configuration
// Used for site URL and dev server host
export const Host =
	process.env["HOST"] ??
	(process.env["NODE_ENV"] === "development"
		? "http://localhost:9999"
		: undefined);

// Link: Modules to exclude from Vite optimization
// Used in optimizeDeps.exclude
export const Link = [
	"@codeeditorland/rest",

	"@codeeditorland/rest/Target/Microsoft/VSCode/out/vs",

	"monaco-editor",
];

// External: Modules to mark as external in Rollup (do not bundle)
// Used in rollupOptions.external
// These are VSCode telemetry dependencies that shouldn't be bundled
export const External = [
	"monaco-editor",

	"@microsoft/1ds-post-js",

	"@microsoft/1ds-core-js",

	"@microsoft/1ds-signalr-js",
];

// Static: Public assets directory (no longer used for VSCode copying)
// The VSCode output is now accessed directly from node_modules/@codeeditorland/output
export const Static = [
	{

		src: toGlob(join(cwd, "Public")),

		dest: ".",

		options: {},
	},
];

// Validate that the expected VSCode files exist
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
