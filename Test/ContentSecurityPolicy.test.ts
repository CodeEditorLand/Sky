/**
 * # Sky/Test/ContentSecurityPolicy.test.ts: pins the shared CSP builder parity
 *
 * @module ContentSecurityPolicy Tests
 *
 * ## Contract
 *
 * - Proves every Sky shell page (`pages/index.astro` and
 *   `Shell/{Browser,BrowserProxy,Electron,Mountain}.astro`) imports the one
 *   shared `ContentSecurityPolicy` builder instead of carrying an inline copy.
 * - Proves the built policy preserves the required directives, the full
 *   trusted-types list, and contains no retired analytics host.
 *
 * ## Limits
 *
 * - Reads the page sources as text; it does not run the Astro compiler.
 */

import { readFileSync } from "node:fs";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
	BuildContentSecurityPolicy,
	ContentSecurityPolicy,
	ContentSecurityPolicyConfiguration,
} from "../Source/Function/CSP.js";

const Pages = [
	"../Source/pages/index.astro",

	"../Source/Shell/Browser.astro",

	"../Source/Shell/BrowserProxy.astro",

	"../Source/Shell/Electron.astro",

	"../Source/Shell/Mountain.astro",
] as const;

const ReadPage = (Relative: string): string =>
	readFileSync(fileURLToPath(new URL(Relative, import.meta.url)), "utf8");

/** Suite proving one shared CSP builder drives every Sky shell page. */
describe("ContentSecurityPolicy", () => {
	/** Every shell page imports and renders the shared builder. */
	it("is shared by every shell page", () => {
		for (const Page of Pages) {
			const Text = ReadPage(Page);

			expect(
				Text.includes(
					'import { ContentSecurityPolicy } from "../Function/CSP";',
				),

				`${Page} imports the shared CSP builder`,
			).toBe(true);

			expect(
				Text.includes("content={ContentSecurityPolicy}"),

				`${Page} renders the shared policy`,
			).toBe(true);

			expect(
				Text.includes("Content-Security-Policy") &&
					!Text.includes('"default-src": ['),

				`${Page} has no inline directive table`,
			).toBe(true);
		}
	});

	/** The builder serialises flags, source lists, and omits disabled rows. */
	it("serialises the shared directive table", () => {
		const Policy = BuildContentSecurityPolicy();

		expect(Policy).toBe(ContentSecurityPolicy);

		expect(Policy).toContain("default-src 'none'");

		expect(Policy).toContain("script-src 'self'");

		expect(Policy).toContain("connect-src 'self'");

		expect(Policy).toContain("http://ipc.localhost");

		expect(Policy).toContain("https://ipc.localhost");

		expect(Policy).toContain("block-all-mixed-content");

		expect(Policy).not.toContain("upgrade-insecure-requests");
	});

	/** The policy keeps every trusted type and drops the retired host. */
	it("preserves trusted types and omits PostHog hosts", () => {
		const Policy = BuildContentSecurityPolicy();

		const TrustedTypes =
			ContentSecurityPolicyConfiguration["trusted-types"];

		expect(Array.isArray(TrustedTypes)).toBe(true);

		for (const Name of TrustedTypes as readonly string[]) {
			expect(Policy).toContain(Name);
		}

		expect(Policy).not.toMatch(/posthog/i);

		expect(Policy).not.toContain("phc_");

		for (const Page of Pages) {
			expect(ReadPage(Page)).not.toMatch(/posthog/i);
		}
	});
});
