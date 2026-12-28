/**
 * # Sky/Test/BuildOpenArg.test.ts: pins URI normalisation for `BuildOpenArg`.
 *
 * @module BuildOpenArg Tests
 *
 * ## Contract
 *
 * - Covers a URL string normalised to the POJO shape (`$mid: 1`, `authority`, `fragment`, `path`, `query`, `scheme`), with the service resolver returning `null`.
 * - Covers a bare path treated as a `file` URI, a URI-like object, a `{ uri }` WorkspaceFolder wrapper, and the service path through `URI.from`.
 * - Covers pass-through of non-URI values: `null`, `42`, `""` and a plain object are returned by identity.
 *
 * ## Limits
 *
 * - Does not cover malformed URI strings, service-constructor failures, or `undefined` input.
 */

import { describe, expect, it } from "vitest";

import BuildOpenArg from "../Source/Function/Sky/Bridge/BuildOpenArg.js";

describe("BuildOpenArg", () => {
	it("parses a URL string into the POJO shape when no service is wired", () => {
		expect(
			BuildOpenArg(() => null, "https://example.com/a?x=1#frag"),
		).toEqual({
			$mid: 1,

			authority: "example.com",

			fragment: "frag",

			path: "/a",

			query: "x=1",

			scheme: "https",
		});
	});

	it("treats a bare path string as a file URI", () => {
		expect(BuildOpenArg(() => null, "/tmp/foo.txt")).toEqual({
			$mid: 1,

			authority: "",

			fragment: "",

			path: "/tmp/foo.txt",

			query: "",

			scheme: "file",
		});
	});

	it("decodes Windows drive letters and percent-encoded segments through the shared URI converter", () => {
		expect(
			BuildOpenArg(
				() => null,

				"file:///D%3A/Developer/work/a%20b.ts?x=1#L2",
			),
		).toEqual({
			$mid: 1,

			authority: "",

			fragment: "L2",

			path: "/D:/Developer/work/a b.ts",

			query: "x=1",

			scheme: "file",
		});
	});

	it("keeps an unparseable URL or malformed percent escape as the original source", () => {
		for (const Source of [
			"file:///D:/bad%ZZ.ts",
			"http://[invalid",
		]) {
			expect(BuildOpenArg(() => null, Source)).toBe(Source);
		}
	});

	it("accepts a URI-like object and a WorkspaceFolder wrapper", () => {
		expect(
			BuildOpenArg(() => null, { path: "/a/b", scheme: "file" }),
		).toMatchObject({ path: "/a/b", scheme: "file" });

		expect(
			BuildOpenArg(() => null, { uri: { path: "/a/c", scheme: "file" } }),
		).toMatchObject({ path: "/a/c", scheme: "file" });
	});

	it("uses the service URI constructor when one is wired", () => {
		const From = (Parts: Record<string, string>) => ({
			Built: true,

			Parts,
		});

		const Result = BuildOpenArg(
			() => ({ URI: { from: From } }),

			"https://example.com/a",
		) as { Built: boolean; Parts: Record<string, string> };

		expect(Result.Built).toBe(true);

		expect(Result.Parts.scheme).toBe("https");

		expect(Result.Parts.authority).toBe("example.com");
	});

	it("passes non-URI values through untouched", () => {
		const Callback = () => null;

		const Value = { command: "x" };

		expect(BuildOpenArg(Callback, null)).toBeNull();

		expect(BuildOpenArg(Callback, 42)).toBe(42);

		expect(BuildOpenArg(Callback, "")).toBe("");

		expect(BuildOpenArg(Callback, Value)).toBe(Value);
	});
});
