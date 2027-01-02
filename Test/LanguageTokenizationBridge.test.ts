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
 * - `InstallSkyBridge/Function/Installers/InstallerThunk.ts` wires the installer
 *   through its generated ownership row (run by `RunGeneratedInstallers.ts`).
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

		Resolved,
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
		const Compute = vi.fn(async (Source: string, LanguageID: string) => ({
			LanguageID,

			colorMap: ["#000000", "#ff0000"],

			tokens: [{ fontStyle: 0, foreground: 1, length: Source.length }],
		}));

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

		Bridge.Channels.get("sky://language/computeFullSyntaxHighlighting")!({
			Payload: { languageId: "typescript", source: "const" },

			RequestIdentifier: "request-1",
		});

		await Flush();

		expect(Compute).toHaveBeenCalledWith("const", "typescript");

		expect(Bridge.Resolved).toEqual([
			{
				RequestID: "request-1",

				Result: {
					LanguageID: "typescript",

					colorMap: ["#000000", "#ff0000"],

					tokens: [{ fontStyle: 0, foreground: 1, length: 5 }],
				},
			},
		]);
	});

	it("forwards tokensAtPosition and resolves an undefined upstream result as null", async () => {
		const Tokens = vi.fn(async (Resource: unknown, Position: unknown) => ({
			Position,

			Resource,

			range: {
				endColumn: 6,
				endLineNumber: 1,
				startColumn: 1,
				startLineNumber: 1,
			},

			type: 2,
		}));

		InstallFakeServices({
			MainThreadLanguages: { $tokensAtPosition: Tokens },
		});

		const Bridge = await InstallBridge();

		const Resource = { path: "/a.ts", scheme: "file" };

		const Position = { column: 3, lineNumber: 1 };

		Bridge.Channels.get("sky://language/tokensAtPosition")!({
			Payload: { position: Position, resource: Resource },

			RequestIdentifier: "request-2",
		});

		await Flush();

		expect(Tokens).toHaveBeenCalledWith(Resource, Position);

		expect(Bridge.Resolved).toEqual([
			{
				RequestID: "request-2",

				Result: {
					Position,

					Resource,

					range: {
						endColumn: 6,
						endLineNumber: 1,
						startColumn: 1,
						startLineNumber: 1,
					},

					type: 2,
				},
			},
		]);

		InstallFakeServices({
			MainThreadLanguages: {
				$tokensAtPosition: vi.fn(async () => undefined),
			},
		});

		Bridge.Channels.get("sky://language/tokensAtPosition")!({
			Payload: { position: Position, resource: Resource },

			RequestIdentifier: "request-3",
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

		Bridge.Channels.get("sky://language/computeFullSyntaxHighlighting")!({
			Payload: { languageId: "plaintext", source: "x" },

			RequestIdentifier: "request-4",
		});

		Bridge.Channels.get("sky://language/tokensAtPosition")!({
			Payload: {
				position: { column: 1, lineNumber: 1 },

				resource: { path: "/a.ts", scheme: "file" },
			},

			RequestIdentifier: "request-5",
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
			Payload: {
				position: { column: 1, lineNumber: 1 },

				resource: { path: "/a.ts", scheme: "file" },
			},

			RequestIdentifier: "request-6",
		});

		Bridge.Channels.get("sky://language/tokensAtPosition")!({
			Payload: {},

			RequestIdentifier: "request-7",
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
		const Compute = vi.fn(async () => ({ colorMap: [], tokens: [] }));

		InstallFakeServices({
			MainThreadLanguages: {
				$computeFullSyntaxHighlighting: Compute,
			},
		});

		const Bridge = await InstallBridge();

		Bridge.Channels.get("sky://language/computeFullSyntaxHighlighting")!({
			Payload: { languageId: "plaintext", source: "x" },
		});

		await Flush();

		expect(Compute).not.toHaveBeenCalled();

		expect(Bridge.Resolved).toEqual([]);
	});

	it("InstallSkyBridge wires the language tokenization installer", () => {
		const BridgeSource = readFileSync(
			fileURLToPath(
				new URL(
					"../Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Installers/InstallerThunk.ts",

					import.meta.url,
				),
			),

			"utf8",
		);

		expect(BridgeSource).toContain(
			'case "InstallLanguageTokenization":',
		);

		expect(BridgeSource).toContain("InstallLanguageTokenization.js");

		expect(BridgeSource).toContain("ResolveUIRequest");
	});
});
