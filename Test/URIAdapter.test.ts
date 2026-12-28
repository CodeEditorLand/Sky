/**
 * # Sky/Test/URIAdapter.test.ts: behavior checks for the shared upstream URI adapter.
 *
 * @module Test/URIAdapter
 *
 * ## Contract
 *
 * - The adapter resolves the upstream URI constructor from `Services.URI` or
 *   `globalThis.__CEL_SERVICES__.URI`; it never relies on a static
 *   `@codeeditorland/rest/` import (see `RestImportBoundary.test.ts`).
 * - String and component inputs revive through the exposed upstream
 *   `URI.parse`/`URI.revive`.
 * - Component extraction normalizes the five wire fields and leaves unknown
 *   values undefined.
 * - Without an exposed constructor, adapters degrade to their documented
 *   fallbacks instead of throwing.
 */

import { beforeEach, describe, expect, it } from "vitest";

import { URI as UpstreamURI } from "@codeeditorland/rest/Target/Microsoft/VSCode/out/vs/base/common/uri.js";

import {
	ExtractURIComponents,
	ReadURIText,
	ReviveURI,
	ReviveURIOrValue,
} from "../Source/Function/Sky/Bridge/URI.js";

describe("Sky shared URI adapter", () => {
	beforeEach(() => {
		(globalThis as any).__CEL_SERVICES__ = { URI: UpstreamURI };
	});

	it("RevivesURIStringsThroughExposedWorkbenchURI", () => {
		const Parsed = ReviveURI("https://example.com/a?x=1#frag");

		expect(Parsed.scheme).toBe("https");

		expect(Parsed.authority).toBe("example.com");

		expect(Parsed.path).toBe("/a");

		expect(Parsed.query).toBe("x=1");

		expect(Parsed.fragment).toBe("frag");

		expect(ReadURIText({ external: "file:///a" })).toBe("file:///a");

		expect(ReadURIText({ path: "/a", scheme: "file" })).toBe("file:///a");
	});

	it("ExtractsComponentsThroughExposedWorkbenchURI", () => {
		expect(ExtractURIComponents({ path: "/a/b", scheme: "file" })).toEqual({
			authority: "",

			fragment: "",

			path: "/a/b",

			query: "",

			scheme: "file",
		});

		expect(ExtractURIComponents("file:///a%20b")).toMatchObject({
			path: "/a b",

			scheme: "file",
		});

		expect(ExtractURIComponents(42)).toBeUndefined();
	});

	it("FallsBackToRawValueOnlyForLenientRevival", () => {
		const Revived = ReviveURIOrValue({
			path: "/a",

			scheme: "file",
		});

		expect(Revived.scheme).toBe("file");

		expect(Revived.path).toBe("/a");

		expect(ReviveURIOrValue(undefined)).toBeUndefined();

		expect(ReviveURI(42)).toBeUndefined();
	});

	it("PrefersExplicitServicesURIOverTheGlobalServicesBag", () => {
		const Stub = {
			parse: (Text: string) => ({ scheme: "stub", text: Text }),
		};

		expect(ReviveURI("custom:value", { URI: Stub })).toEqual({
			scheme: "stub",

			text: "custom:value",
		});
	});

	it("DegradesWithoutThrowingWhenNoURIConstructorIsExposed", () => {
		delete (globalThis as any).__CEL_SERVICES__;

		expect(ReviveURI("file:///a")).toBeUndefined();

		expect(ReviveURIOrValue("file:///a")).toBe("file:///a");

		expect(ReviveURIOrValue({ path: "/a", scheme: "file" })).toEqual({
			path: "/a",

			scheme: "file",
		});

		expect(ExtractURIComponents("file:///a")).toBeUndefined();

		expect(ExtractURIComponents({ path: "/a/b", scheme: "file" })).toEqual({
			authority: "",

			fragment: "",

			path: "/a/b",

			query: "",

			scheme: "file",
		});
	});
});
