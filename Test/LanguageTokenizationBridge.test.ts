/**
 * # Sky/Test/LanguageTokenizationBridge.test.ts: Sky forwards language tokenization round-trips to upstream MainThreadLanguages.
 *
 * @module Test/LanguageTokenizationBridge
 *
 * ## Contract
 *
 * - `InstallLanguageTokenization` registers
 *   `sky://language/computeFullSyntaxHighlighting` and
 *   `sky://language/tokensAtPosition`, calls the upstream
 *   `__CEL_SERVICES__.MainThreadLanguages` delegate methods with the payload
 *   fields Mountain normalized, and resolves the awaited result verbatim
 *   through `ResolveUIRequest`.
 * - A `tokensAtPosition` result of `undefined` is resolved as `null`; a
 *   missing delegate or a thrown upstream call resolves `{ Error: <message> }`
 *   so Mountain answers an error frame instead of waiting for the timeout.
 * - A payload without a `RequestIdentifier` is ignored (no resolve call).
 * - `InstallSkyBridge.ts` wires the installer through `RunInstaller`.
 * - `MUST` fail on any lost result, wrong argument or unanswered request.
 *
 * ## Limits
 *
 * - Uses a fake `MainThreadLanguages` delegate and fake `ResolveUIRequest`;
 *   the real workbench tokenizer and Tauri transport are not executed.
 */

import { readFileSync } from "node:fs";

import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it, vi } from "vitest";

import InstallLanguageTokenization from "../Source/Function/Sky/Bridge/InstallLanguageTokenization.js";

import { InstallFakeServices } from "./FakeBridge.js";

/** Drain the async handler's awaited upstream call and resolve microtasks. */
const Flush = async (): Promise<void> => {
	for (let Turn = 0; Turn < 4; Turn++) {
		await new Promise((Resolve) => setTimeout(Resolve, 0));
	}
};

/** Recording bridge: captures registered channels and resolved UI requests. */
const CreateBridge = () => {
	const Channels = new Map<string, (Payload: any) => void>();

	const Resolved: Array<{ RequestID: string; Result: unknown }> = [];

	return {
		Channels,

		Resolved,

		Register: async (
			Channel: string,
			Handler: (Payload: any) => void,
		): Promise<void> => {
			Channels.set(Channel, Handler);
		},

		ResolveUIRequest: async (
			RequestID: string,
			Result: unknown,
		): Promise<void> => {
			Resolved.push({ RequestID, Result });
		},
	};
};

/** Install the bridge with a recording `ResolveUIRequest`. */
const InstallBridge = async () => {
	const Bridge = CreateBridge();

	await InstallLanguageTokenization({
		Register: Bridge.Register,

		ResolveUIRequest: Bridge.ResolveUIRequest,
	});

	return Bridge;
};

describe("language tokenization bridge", () => {
	afterEach(() => {
		InstallFakeServices(null);
	});

	it("forwards computeFullSyntaxHighlighting and resolves the upstream shape verbatim", async () => {
		const Compute = vi.fn(
			async (Source: string, LanguageID: string) => ({
				tokens: [{ length: Source.length, foreground: 1, fontStyle: 0 }],

				colorMap: ["#000000", "#ff0000"],

				LanguageID,
			}),
		);

		InstallFakeServices({
			MainThreadLanguages: {
				$computeFullSyntaxHighlighting: Compute,
			},
		});

		const Bridge = await InstallBridge();

		expect([...Bridge.Channels.keys()].sort()).toEqual([
			"sky://language/computeFullSyntaxHighlighting",

			"sky://language/tokensAtPosition",
		]);

		Bridge.Channels.get(
			"sky://language/computeFullSyntaxHighlighting",
		)!({
			RequestIdentifier: "request-1",

			Payload: { source: "const", languageId: "typescript" },
		});

		await Flush();

		expect(Compute).toHaveBeenCalledWith("const", "typescript");

		expect(Bridge.Resolved).toEqual([
			{
				RequestID: "request-1",

				Result: {
					tokens: [
						{ length: 5, foreground: 1, fontStyle: 0 },
					],

					colorMap: ["#000000", "#ff0000"],

					LanguageID: "typescript",
				},
			},
		]);
	});

	it("forwards tokensAtPosition and resolves an undefined upstream result as null", async () => {
		const Tokens = vi.fn(
			async (Resource: unknown, Position: unknown) => ({
				type: 2,

				range: {
					startLineNumber: 1,
					startColumn: 1,
					endLineNumber: 1,
					endColumn: 6,
				},

				Resource,

				Position,
			}),
		);

		InstallFakeServices({
			MainThreadLanguages: { $tokensAtPosition: Tokens },
		});

		const Bridge = await InstallBridge();

		const Resource = { scheme: "file", path: "/a.ts" };

		const Position = { lineNumber: 1, column: 3 };

		Bridge.Channels.get("sky://language/tokensAtPosition")!({
			RequestIdentifier: "request-2",

			Payload: { resource: Resource, position: Position },
		});

		await Flush();

		expect(Tokens).toHaveBeenCalledWith(Resource, Position);

		expect(Bridge.Resolved).toEqual([
			{
				RequestID: "request-2",

				Result: {
					type: 2,

					range: {
						startLineNumber: 1,
						startColumn: 1,
						endLineNumber: 1,
						endColumn: 6,
					},

					Resource,

					Position,
				},
			},
		]);

		InstallFakeServices({
			MainThreadLanguages: {
				$tokensAtPosition: vi.fn(async () => undefined),
			},
		});

		Bridge.Channels.get("sky://language/tokensAtPosition")!({
			RequestIdentifier: "request-3",

			Payload: { resource: Resource, position: Position },
		});

		await Flush();

		expect(Bridge.Resolved.at(-1)).toEqual({
			RequestID: "request-3",

			Result: null,
		});
	});

	it("resolves an explicit Error reply when the upstream accessor is unavailable", async () => {
		InstallFakeServices({});

		const Bridge = await InstallBridge();

		Bridge.Channels.get(
			"sky://language/computeFullSyntaxHighlighting",
		)!({
			RequestIdentifier: "request-4",

			Payload: { source: "x", languageId: "plaintext" },
		});

		Bridge.Channels.get("sky://language/tokensAtPosition")!({
			RequestIdentifier: "request-5",

			Payload: {
				resource: { scheme: "file", path: "/a.ts" },

				position: { lineNumber: 1, column: 1 },
			},
		});

		await Flush();

		expect(Bridge.Resolved).toHaveLength(2);

		for (const Entry of Bridge.Resolved) {
			expect(Entry.Result).toMatchObject({
				Error: expect.stringContaining(
					"upstream MainThreadLanguages accessor is not exposed",
				),
			});
		}
	});

	it("resolves an explicit Error reply when the upstream call throws or arguments are missing", async () => {
		InstallFakeServices({
			MainThreadLanguages: {
				$tokensAtPosition: vi.fn(async () => {
					throw new Error("model lookup failed");
				}),
			},
		});

		const Bridge = await InstallBridge();

		Bridge.Channels.get("sky://language/tokensAtPosition")!({
			RequestIdentifier: "request-6",

			Payload: {
				resource: { scheme: "file", path: "/a.ts" },

				position: { lineNumber: 1, column: 1 },
			},
		});

		Bridge.Channels.get("sky://language/tokensAtPosition")!({
			RequestIdentifier: "request-7",

			Payload: {},
		});

		await Flush();

		expect(Bridge.Resolved).toHaveLength(2);

		expect(
			Bridge.Resolved.find((Entry) => Entry.RequestID === "request-6"),
		).toEqual({
			RequestID: "request-6",

			Result: { Error: "model lookup failed" },
		});

		expect(
			Bridge.Resolved.find((Entry) => Entry.RequestID === "request-7"),
		).toEqual({
			RequestID: "request-7",

			Result: { Error: "missing resource or position" },
		});
	});

	it("ignores a payload without a RequestIdentifier", async () => {
		const Compute = vi.fn(async () => ({ tokens: [], colorMap: [] }));

		InstallFakeServices({
			MainThreadLanguages: {
				$computeFullSyntaxHighlighting: Compute,
			},
		});

		const Bridge = await InstallBridge();

		Bridge.Channels.get(
			"sky://language/computeFullSyntaxHighlighting",
		)!({ Payload: { source: "x", languageId: "plaintext" } });

		await Flush();

		expect(Compute).not.toHaveBeenCalled();

		expect(Bridge.Resolved).toEqual([]);
	});

	it("InstallSkyBridge wires the language tokenization installer", () => {
		const BridgeSource = readFileSync(
			fileURLToPath(
				new URL(
					"../Source/Function/Sky/Bridge/Function/InstallSkyBridge.ts",
					import.meta.url,
				),
			),

			"utf8",
		);

		expect(BridgeSource).toContain(
			'RunInstaller("InstallLanguageTokenization"',
		);

		expect(BridgeSource).toContain("../InstallLanguageTokenization.js");

		expect(BridgeSource).toContain("ResolveUIRequest,");
	});
});
