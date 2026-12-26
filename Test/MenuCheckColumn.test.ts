/**
 * # Sky/Test/MenuCheckColumn.test.ts: pins the menu check-column contract in the WorkbenchInteractivity payload
 *
 * @module MenuCheckColumn Tests
 *
 * ## Contract
 *
 * - The Rest `WorkbenchInteractivity` payload must not force `visibility` or
 *   `opacity` on workbench internals. VS Code's menu CSS hides
 *   `.menu-item-check` until its `.action-menu-item` is `.checked`; a blanket
 *   `!important` visibility override on `.codicon` makes the check-column
 *   codicon tick render on every menu row (an extra tick beside unchecked
 *   checkbox items and a tick on every other menu row).
 * - The payload must not style `.monaco-menu` / `.menu-item-check` or inject
 *   any `content:` glyph: the menu check column belongs to upstream VS Code.
 * - The payload still forces `pointer-events: auto` on the workbench input and
 *   action surfaces.
 *
 * ## Limits
 *
 * - Reads the payload source as text and extracts its injected CSS string
 *   literals; it does not run the TypeScript compiler or a browser.
 */

import { readFileSync } from "node:fs";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const PayloadPath =
	"../../Rest/Configuration/Source/Rewrite/Program/Payload/WorkbenchInteractivity.ts";

const Payload = readFileSync(
	fileURLToPath(new URL(PayloadPath, import.meta.url)),

	"utf8",
);

/** Extract the CSS built by `Style.textContent = [ ... ].join("\n")`. */
const InjectedCSS = (): string => {

	const Start = Payload.indexOf("Style.textContent = [");

	const End = Payload.indexOf("].join", Start);

	expect(
		Start,

		"payload assigns Style.textContent from a literal array",
	).toBeGreaterThanOrEqual(0);

	expect(End, "payload closes the Style.textContent array").toBeGreaterThan(
		Start,
	);

	const Array = Payload.slice(Start, End);

	const Parts = [...Array.matchAll(/^\s*"((?:[^"\\]|\\.)*)",?\s*$/gm)].map(
		(Match) => JSON.parse(`"${Match[1]}"`) as string,
	);

	return Parts.join("\n");
};

/** Split a flat CSS string into `{ selectors, declarations }` rules. */
const Rules = (CSS: string) =>
	CSS.split("}")
		.map((Block) => Block.trim())
		.filter((Block) => Block.includes("{"))
		.map((Block) => {
			const Open = Block.indexOf("{");

			return {
				declarations: Block.slice(Open + 1),

				selectors: Block.slice(0, Open)
					.split(",")
					.map((Selector) => Selector.trim())
					.filter(Boolean),
			};
		});

/** Suite proving the interactivity payload leaves menu check visibility to VS Code. */
describe("MenuCheckColumn", () => {
	/** No blanket visibility/opacity override may reach a menu check codicon. */
	it("never forces visibility or opacity on workbench internals", () => {
		const CSS = InjectedCSS();

		expect(CSS).not.toMatch(/visibility\s*:\s*visible\s*!important/i);

		expect(CSS).not.toMatch(/opacity\s*:\s*1\s*!important/i);

		for (const Rule of Rules(CSS)) {
			if (Rule.selectors.includes(".monaco-workbench .codicon")) {
				expect(Rule.declarations).toContain(
					"pointer-events: auto !important",
				);

				expect(Rule.declarations).not.toMatch(
					/\b(?:visibility|opacity)\s*:/i,
				);
			}
		}
	});

	/** Upstream VS Code owns the check column; Land must not add glyphs or rules. */
	it("does not style the menu check column or inject a tick glyph", () => {
		const CSS = InjectedCSS();

		expect(CSS).not.toContain("menu-item-check");

		expect(CSS).not.toContain(".monaco-menu");

		expect(CSS).not.toMatch(/(?:^|[;{\s])content\s*:/);

		expect(CSS).not.toMatch(/codicon-menu-selection|eab2|2713|2714/i);
	});

	/** The clickability fix the payload exists for is still emitted. */
	it("still forces pointer-events on the input and action surfaces", () => {
		const CSS = InjectedCSS();

		for (const Selector of [
			".monaco-workbench .monaco-inputbox",

			".monaco-workbench .monaco-findInput",

			".monaco-workbench .monaco-action-bar",

			".monaco-workbench .action-item",

			".monaco-workbench .action-label",

			".monaco-workbench .codicon",
		]) {
			const Rule = Rules(CSS).find((Each) =>
				Each.selectors.includes(Selector),
			);

			expect(Rule, `${Selector} has a rule`).toBeDefined();

			expect(
				Rule?.declarations,

				`${Selector} keeps pointer-events: auto`,
			).toContain("pointer-events: auto !important");
		}
	});
});
