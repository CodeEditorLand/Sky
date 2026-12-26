/**
 * # Sky/Test/SearchBridge.test.ts: AI settings-search provider error propagation.
 *
 * @module Test/SearchBridge
 *
 * ## Contract
 *
 * - `InstallSearch` mirrors `sky://aiSettingsSearch/providerRegistered` into
 *   the exposed `IAiSettingsSearchService` provider.
 * - A rejected `startAiSettingsSearch` dispatch rejects `searchSettings` with
 *   the original structured error and dispatches `cel:ai-settings:error` with
 *   the normalized error, method, search id and `outcome: "Degraded"`.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Uses a fake host invoke and fake services; no live Mountain/Vine RPC.
 */

import { describe, expect, it, vi } from "vitest";

import InstallSearch from "../Source/Function/Sky/Bridge/InstallSearch.js";

import {
	CreateFakeBridge,
	InstallFakeDOM,
	InstallFakeServices,
} from "./FakeBridge.js";

const TokenOf = () => ({
	isCancellationRequested: false,

	onCancellationRequested: vi.fn(() => ({ dispose: vi.fn() })),
});

describe("Sky AI settings-search bridge", () => {
	it("rejects searchSettings with the structured error and dispatches cel:ai-settings:error", async () => {
		const { Dispatched } = InstallFakeDOM();

		const Structured = Object.assign(
			new Error("Renderer:Remote:-32000:provider gap"),

			{
				Code: -32000,

				DataJSON: {
					detail: "no provider is registered",

					method: "ExtHostAiSettingsSearch$startSearch",
				},

				Detail: "no provider is registered",

				Message: "provider gap",

				Method: "ExtHostAiSettingsSearch$startSearch",

				name: "RendererRpcError",
			},
		);

		const AiSettingsSearch = {
			handleSearchResult: vi.fn(),

			registerSettingsSearchProvider: vi.fn(() => ({ dispose: vi.fn() })),
		};

		const Services: Record<string, unknown> = {
			AiSettingsSearch,

			Search: { registerSearchResultProvider: vi.fn() },
		};

		InstallFakeServices(Services);

		const Invoke = vi.fn(async (Command: string) => {
			if (Command === "DispatchFrontendCommand") throw Structured;

			return undefined;
		});

		const Bridge = CreateFakeBridge();

		await InstallSearch({
			GetServices: () => Services as any,

			Invoke,

			Register: Bridge.Register,
		});

		await Bridge.Emit("sky://aiSettingsSearch/providerRegistered", {
			handle: "ai-1",
		});

		const Provider = AiSettingsSearch.registerSettingsSearchProvider.mock
			.calls[0]?.[0] as {
			searchSettings: (
				Query: string,

				Option: unknown,

				Token: ReturnType<typeof TokenOf>,
			) => Promise<void>;
		};

		expect(Provider).toBeDefined();

		await expect(
			Provider.searchSettings("query", undefined, TokenOf()),
		).rejects.toBe(Structured);

		const ErrorEvent = Dispatched.find(
			(Event) =>
				Event.Target === "window" &&
				Event.Type === "cel:ai-settings:error",
		);

		expect(ErrorEvent?.Detail).toMatchObject({
			error: {
				code: -32000,

				data: {
					detail: "no provider is registered",

					method: "ExtHostAiSettingsSearch$startSearch",
				},

				detail: "no provider is registered",

				message: "provider gap",

				method: "ExtHostAiSettingsSearch$startSearch",

				name: "RendererRpcError",
			},

			method: "ExtHostAiSettingsSearch$startSearch",

			outcome: "Degraded",

			searchId: expect.stringMatching(/^ai-/),
		});
	});
});
