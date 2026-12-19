/**
 * @module BuildOpenArg Tests
 * @description
 * Pins the URI normalisation that crosses Sky → Cocoon → extension: URL
 * strings, filesystem paths, URI-like objects, WorkspaceFolder wrappers, the
 * service constructor path, and pass-through for non-URI values.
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
