/**
 * # Sky/Test/CrossLanguageSplit.test.ts: the Sky bridge loads only the Output DTO family.
 *
 * @module Test/CrossLanguageSplit
 *
 * ## Contract
 *
 * - the decomposed `InstallEditorAndOutput/` leaves import the generated Output family module
 *   (`@codeeditorland/common/Generated/Contract/CrossLanguage/Output.js`) and
 *   never the full compatibility barrel, so installing the bridge evaluates
 *   only the Output DTO codecs plus the compact shared `CodecRuntime` helper
 *   module (`Codec`/`JSONValue` imports are type-only).
 * - The compatibility barrel `CrossLanguage.ts` re-exports the shared module
 *   and every contract family module so existing consumers keep their imports.
 *
 * ## Limits
 *
 * - Static layout/import assertions; the DTO codec behavior is covered by the
 *   Common `CrossLanguage.test.ts` suite and the Maintain generator owns the
 *   emitted bytes.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "..", "..", "..");

const Read = (...Parts: string[]): string =>
	fs.readFileSync(path.join(LandRoot, ...Parts), "utf8");

/** Concatenated TypeScript source of the decomposed installer leaves under `<Parts>/`. */
const ReadTree = (...Parts: string[]): string => {
	const Root = path.join(LandRoot, ...Parts);

	const Files: string[] = [];

	const Walk = (Directory: string): void => {
		for (const Entry of fs.readdirSync(Directory, {
			withFileTypes: true,
		})) {
			const At = path.join(Directory, Entry.name);

			if (Entry.isDirectory()) {
				Walk(At);
			} else if (Entry.isFile() && Entry.name.endsWith(".ts")) {
				Files.push(At);
			}
		}
	};

	Walk(Root);

	Files.sort();

	return Files.map((At) => fs.readFileSync(At, "utf8")).join("\n");
};

const Families = [
	"StatusBar",

	"SourceControl",

	"Storage",

	"Terminal",

	"Task",

	"Debug",

	"Notebook",

	"Comments",

	"Webview",

	"Authentication",

	"Telemetry",

	"TreeView",

	"Output",

	"Configuration",

	"Workspace",

	"Chat",

	"Testing",
];

describe("CrossLanguage split layout", () => {
	it("loads only the Output DTO family module from the Sky bridge installer", () => {
		const Installer = ReadTree(
			"Element",

			"Sky",

			"Source",

			"Function",

			"Sky",

			"Bridge",

			"InstallEditorAndOutput",
		);

		expect(Installer).toContain(
			'} from "@codeeditorland/common/Generated/Contract/CrossLanguage/Output.js";',
		);

		expect(Installer).not.toContain(
			'from "@codeeditorland/common/Generated/Contract/CrossLanguage.js"',
		);

		const Output = Read(
			"Element",

			"Common",

			"TypeScript",

			"Generated",

			"Contract",

			"CrossLanguage",

			"Output.ts",
		);

		expect(Output).toContain('} from "./CodecRuntime.js";');

		expect(Output).not.toContain('from "../../../Function/Boundary.js";');
	});

	it("re-exports the shared module and every family module from the compatibility barrel", () => {
		const Barrel = Read(
			"Element",

			"Common",

			"TypeScript",

			"Generated",

			"Contract",

			"CrossLanguage.ts",
		);

		expect(Barrel).toContain('export * from "./CrossLanguage/Shared.js";');

		for (const Family of Families) {
			expect(Barrel).toContain(
				`export * from "./CrossLanguage/${Family}.js";`,
			);
		}

		expect(Barrel).not.toContain("CodecRuntime.js");

		expect(Barrel).not.toContain("Define_Codec");
	});
});
