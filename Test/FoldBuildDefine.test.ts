/**
 * # Sky/Test/FoldBuildDefine.test.ts: build-baked flags fold only through static `import.meta.env` reads.
 *
 * @module Test/FoldBuildDefine
 *
 * ## Contract
 *
 * - Every runtime reader of the build-baked `Disable`, `Smoke` and `PROD`
 *   flags reads them as static dotted `import.meta.env.<Flag>` members, never
 *   through an `(import.meta as ...)` alias plus a bracket lookup: only a
 *   static member is replaced by Vite's define table and constant-folded.
 * - No authored `.ts`/`.astro` file under `Source/` uses the dynamic
 *   `import.meta as` alias or a `Meta["..."]` bracket read of the environment.
 * - `Source/env.d.ts` declares the build-baked flag vocabulary (`Disable`,
 *   `DisableUIFixes`, `Smoke`, `Trace`) so the dotted reads stay legal under
 *   `noPropertyAccessFromIndexSignature`.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Static source scan only; the actual Vite define folding is verified by the
 *   build owner's bundle inspection.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const Here = path.dirname(fileURLToPath(import.meta.url));

const SourceRoot = path.resolve(Here, "..", "Source");

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(SourceRoot, Relative), "utf8");

const Collect = (Directory: string, Out: string[] = []): string[] => {
	for (const Entry of fs.readdirSync(Directory, { withFileTypes: true })) {
		const Full = path.join(Directory, Entry.name);

		if (Entry.isDirectory()) Collect(Full, Out);
		else if (Entry.name.endsWith(".ts") || Entry.name.endsWith(".astro"))
			Out.push(Full);
	}

	return Out;
};

const Readers: ReadonlyArray<readonly [string, string]> = [
	[
		"Function/Sky/Bridge/Function/InstallSkyBridge/Function/ResolveLandDisabled.ts",
		"Disable",
	],

	[
		"Function/Sky/Bridge/Function/InstallSkyBridge/Function/Diagnostics/InstallCelDispatchTracking.ts",
		"PROD",
	],

	["Workbench/Bundled/Electron/Entry.ts", "Disable"],

	["Workbench/Bundled/Electron/Entry.ts", "PROD"],

	["Function/SmokeTest/Run/Command/Catalog/Smoke/Test.ts", "Smoke"],

	["Function/SmokeTest/Auto/Diagnose/Input.ts", "Disable"],
];

describe("build-baked Sky flags fold at build time", () => {
	it("no authored source uses a dynamic import.meta env alias", () => {
		for (const Full of Collect(SourceRoot)) {
			const Source = fs.readFileSync(Full, "utf8");

			const Relative = path.relative(SourceRoot, Full);

			expect(Source, Relative).not.toMatch(/import\.meta as\s*\{/);

			expect(Source, Relative).not.toMatch(/Meta\["/);

			expect(Source, Relative).not.toMatch(/import\.meta\.env\[/);
		}
	});

	it("every build-flag reader keeps its static dotted member read", () => {
		for (const [Relative, Flag] of Readers) {
			expect(Read(Relative), `${Relative} reads ${Flag}`).toContain(
				`import.meta.env.${Flag}`,
			);
		}
	});

	it("env.d.ts declares the build-baked flag vocabulary", () => {
		const Declarations = Read("env.d.ts");

		for (const Flag of ["Disable", "DisableUIFixes", "Smoke", "Trace"]) {
			expect(Declarations, Flag).toContain(`readonly ${Flag}?`);
		}
	});
});
