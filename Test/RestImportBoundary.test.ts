/**
 * # Sky/Test/RestImportBoundary.test.ts: browser bundle boundary for upstream Rest imports.
 *
 * @module Test/RestImportBoundary
 *
 * ## Contract
 *
 * - No `Source/**` module uses a static value `import` or `export ... from` of
 *   `@codeeditorland/rest/...`. Sky's non-bundled Vite build externalizes that
 *   prefix, so a static value import survives as a bare browser specifier and
 *   fails module evaluation for the whole chunk that imports it. That is how
 *   `InstallTasksAndDecorations` (task bootstrap + decorations) and `URI`
 *   stopped loading in attempt 14.
 * - Type-only static imports and dynamic `import(...)` of Rest entries remain
 *   allowed: types erase at build time and the bundled workbench entries load
 *   Rest dynamically only when `Pack` is active.
 * - `URI.ts` and `InstallTaskService.ts` carry no `@codeeditorland/rest/`
 *   specifier at all: URI resolves from `__CEL_SERVICES__.URI` and the task
 *   system platform uses the numeric upstream `Platform` enum values.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Reads the authored repository tree only; it does not inspect compiled
 *   output under `Target/` or `node_modules/`.
 * - Comment stripping is lexical (`/* ... *\/` and whole-line `//`); an inline
 *   trailing `//` comment is not stripped.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const Here = path.dirname(fileURLToPath(import.meta.url));

const Root = path.resolve(Here, "..");

const RestPrefix = "@codeeditorland/rest/";

function Walk(Directory: string, Extensions: string[]): string[] {

	if (!fs.existsSync(Directory)) return [];

	const Out: string[] = [];

	for (const Entry of fs.readdirSync(Directory, { withFileTypes: true })) {
		if (Entry.name === "node_modules" || Entry.name === "Target") continue;

		const Full = path.join(Directory, Entry.name);

		if (Entry.isDirectory()) {
			Out.push(...Walk(Full, Extensions));
		} else if (
			Extensions.some((Extension) => Entry.name.endsWith(Extension))
		) {
			Out.push(Full);
		}
	}

	return Out;
}

function StripComments(Text: string): string {

	return Text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

function Relative(File: string): string {

	return path.relative(Root, File);
}

function StaticRestImports(Code: string): string[] {

	const Found: string[] = [];

	const Patterns = [
		/^\s*import\s+(?!type\b)(?:[^'"]*?\sfrom\s*)?["']([^"']+)["']/gm,

		/^\s*export\s+(?!type\b)(?:\*|\{[^}]*\})\s*from\s*["']([^"']+)["']/gm,
	];

	for (const Pattern of Patterns) {
		for (const Match of Code.matchAll(Pattern)) {
			const Specifier = Match[1] ?? "";

			if (
				Specifier === "@codeeditorland/rest" ||
				Specifier.startsWith(RestPrefix)
			) {
				Found.push(Specifier);
			}
		}
	}

	return Found;
}

describe("Sky browser bridge Rest import boundary", () => {
	it("Source contains no static value import or re-export from Rest", () => {
		const Files = Walk(path.join(Root, "Source"), [
			".ts",

			".tsx",

			".astro",
		]);

		expect(Files.length).toBeGreaterThan(0);

		const Violations: string[] = [];

		for (const File of Files) {
			const Code = StripComments(fs.readFileSync(File, "utf8"));

			for (const Specifier of StaticRestImports(Code)) {
				Violations.push(`${Relative(File)} -> ${Specifier}`);
			}
		}

		expect(Violations).toEqual([]);
	});

	it("Task bootstrap and URI adapter carry no Rest specifier in code", () => {
		for (const RelativeFile of [
			"Source/Function/Sky/Bridge/URI.ts",

			"Source/Function/Sky/Bridge/InstallTaskService.ts",
		]) {
			const Code = StripComments(
				fs.readFileSync(path.join(Root, RelativeFile), "utf8"),
			);

			expect(Code, RelativeFile).not.toContain(RestPrefix);
		}
	});
});
