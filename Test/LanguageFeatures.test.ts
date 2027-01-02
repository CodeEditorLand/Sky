/**
 * # Sky/Test/LanguageFeatures.test.ts: behavior tests for wildcard Monaco language-feature providers.
 *
 * @module Test/LanguageFeatures
 *
 * ## Contract
 *
 * - In a non-native shell, `InstallLanguageFeatures({ GetServices, Invoke })`
 *   registers a wildcard
 *   (`{ exclusive: false, language: "*" }`) provider on the 31
 *   `LanguageFeatures` registries it owns (the 32nd,
 *   `inlineCompletionsProvider`, is registered by `InstallInlineCompletions`),
 *   the provider-only `WorkspaceSymbolProviderRegistry` (`register(provider)`
 *   one argument) and the call/type hierarchy registries.
 * - Under native extension-host RPC (`__LAND_EXTHOST_NATIVE_RPC__ = true`)
 *   both language installers register nothing: stock
 *   `MainThreadLanguageFeatures` owns every extension provider and every
 *   `$emit*` refresh event through Cocoon's raw relay. The wildcard providers
 *   exist only as the explicit non-native fallback.
 * - Hover forwards `language:provideHover` with zero-based
 *   `{ line, character }`, the URI text, the hover context and a `requestId`;
 *   a cancelled token sends `language:cancelRequest` with the same id.
 * - Semantic tokens forward `previousResultId` only when Monaco echoes the last
 *   handle-scoped result id (`<handle>:<adapter id>`): the first full/range
 *   request sends none, a matching result id forwards the raw adapter id, and a
 *   stale or foreign result id sends none.
 * - Completions inflate the compressed suggest DTO letter keys and stamp the
 *   provider handle; workspace symbols query `language:provideWorkspaceSymbols`,
 *   revive `$mid` URIs and stamp `_providerHandle`.
 * - When no registry is exposed the installer retries once on
 *   `cel:services-ready`.
 * - In a non-native shell, `InstallInlineCompletions` registers the
 *   inline-completions provider,
 *   forwards `language:provideInlineCompletions` with 0-based position and
 *   the request id, preserves `pid`/`idx`/`_providerHandle` and the list
 *   flags, wraps `insertText` as `{ snippet }` only for `isSnippet`, forwards
 *   `language:freeInlineCompletionsList` on dispose, and relays the
 *   unification state to Cocoon on install and on `onDidStateChange`.
 * - `Services.d.ts` declares the 32 registry fields and the workspace-symbol
 *   registry; Rest exposes the workspace-symbol registry for quick open.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - The fake registries only capture the registered provider; Monaco's
 *   provider invocation machinery is not executed.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { GlobalProviderRegistrationBroker } from "@codeeditorland/common/Generated/ProviderRegistration/ProviderRegistration.js";
import { beforeEach, describe, expect, it, vi } from "vitest";

import InstallInlineCompletions from "../Source/Function/Sky/Bridge/InstallInlineCompletions.js";
import InstallLanguageFeatures from "../Source/Function/Sky/Bridge/InstallLanguageFeatures.js";
import { SkyLanguageFeatureProviderRows } from "../Source/Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";
import { SkyBridgeMethodRows } from "../Source/Generated/Bridge/SkyBridgeAdapters/MethodRows.js";
import {
	CreateFakeURI,
	InstallFakeDOM,
	InstallFakeServices,
	InstallFakeTauri,
} from "./FakeBridge.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(LandRoot, Relative), "utf8");

const ServicesSource = Read(
	"Element/Sky/Source/Function/Sky/Bridge/Services.d.ts",
);

const AccessorSource = Read(
	"Element/Rest/Configuration/Source/Rewrite/Program/Payload/CELExposeAccessor.ts",
);

/** The 32 `ILanguageFeaturesService` registry fields Sky types. */
const RegistryFields = [
	"completionProvider",

	"hoverProvider",

	"signatureHelpProvider",

	"definitionProvider",

	"typeDefinitionProvider",

	"implementationProvider",

	"referenceProvider",

	"documentHighlightProvider",

	"documentSymbolProvider",

	"codeActionProvider",

	"codeLensProvider",

	"documentFormattingEditProvider",

	"documentRangeFormattingEditProvider",

	"onTypeFormattingEditProvider",

	"renameProvider",

	"linkProvider",

	"colorProvider",

	"foldingRangeProvider",

	"declarationProvider",

	"selectionRangeProvider",

	"inlayHintsProvider",

	"documentSemanticTokensProvider",

	"documentRangeSemanticTokensProvider",

	"linkedEditingRangeProvider",

	"evaluatableExpressionProvider",

	"inlineValuesProvider",

	"documentPasteEditProvider",

	"documentDropEditProvider",

	"inlineCompletionsProvider",

	"multiDocumentHighlightProvider",

	"newSymbolNamesProvider",

	"structuralDiffProvider",
];

/** Build the exposed service bag with one fake registry per field. */
const BuildServices = (): {
	Registries: Record<string, { register: ReturnType<typeof vi.fn> }>;

	Services: Record<string, unknown>;

	Workspace: { register: ReturnType<typeof vi.fn> };
} => {
	const Registries: Record<string, { register: ReturnType<typeof vi.fn> }> =
		{};

	for (const Field of RegistryFields)
		Registries[Field] = { register: vi.fn() };

	const Workspace = { register: vi.fn() };

	const Services: Record<string, unknown> = {
		CallHierarchyProviderRegistry: { register: vi.fn() },

		LanguageFeatures: Registries,

		TypeHierarchyProviderRegistry: { register: vi.fn() },

		URI: CreateFakeURI(),

		WorkspaceSymbolProviderRegistry: Workspace,
	};

	return { Registries, Services, Workspace };
};

const TokenOf = () => ({
	isCancellationRequested: false,

	onCancellationRequested: vi.fn(() => ({ dispose: vi.fn() })),
});

const MethodCalls = (Invoke: ReturnType<typeof vi.fn>, Method: string): any[] =>
	Invoke.mock.calls

		.filter(
			([Command, Args]) =>
				Command === "MountainIPCInvoke" && Args?.method === Method,
		)

		.map(([, Args]) => Args);

describe("wildcard Monaco language-feature install", () => {
	beforeEach(() => {
		GlobalProviderRegistrationBroker.Clear();
	});

	it("registers the wildcard selector on every exposed registry", async () => {
		InstallFakeDOM();

		const { Registries, Services, Workspace } = BuildServices();

		InstallFakeServices(Services);

		const Invoke = vi.fn(async () => ({}));

		await InstallLanguageFeatures({
			GetServices: () => Services,

			Invoke,
		});

		for (const Field of RegistryFields) {
			if (Field === "inlineCompletionsProvider") continue;

			expect(Registries[Field]!.register, Field).toHaveBeenCalledTimes(1);

			const [Selector, Provider] =
				Registries[Field]!.register.mock.calls[0]!;

			expect(Selector).toEqual({ exclusive: false, language: "*" });

			expect(Provider).toBeTypeOf("object");
		}

		// Inline completions live in their own installer
		// (`InstallInlineCompletions`), not in the language-feature table.
		expect(
			Registries["inlineCompletionsProvider"]!.register,
		).not.toHaveBeenCalled();

		expect(Workspace.register).toHaveBeenCalledTimes(1);

		expect(Workspace.register.mock.calls[0]).toHaveLength(1);

		expect(Workspace.register.mock.calls[0]![0]).toBeTypeOf("object");
	});

	it("forwards hover with zero-based positions and cancels with the request id", async () => {
		InstallFakeDOM();

		const { Registries, Services } = BuildServices();

		InstallFakeServices(Services);

		let Cancel: (() => void) | undefined;

		const Invoke = vi.fn(async (Command: string, Args?: any) => {
			if (Command !== "MountainIPCInvoke") return undefined;

			if (Args?.method === "language:provideHover") {
				Cancel?.();

				return { contents: [{ value: "hover text" }] };
			}

			return undefined;
		});

		await InstallLanguageFeatures({
			GetServices: () => Services,

			Invoke,
		});

		const Hover = Registries["hoverProvider"]!.register.mock.calls[0]![1];

		const Token = {
			isCancellationRequested: false,

			onCancellationRequested: vi.fn((Handler: () => void) => {
				Cancel = Handler;

				return { dispose: vi.fn() };
			}),
		};

		const Result = await Hover.provideHover(
			{ uri: { toString: () => "file:///a.ts" } },

			{ column: 5, lineNumber: 3 },

			Token,

			{ includeDeclaration: true },
		);

		const Calls = MethodCalls(Invoke, "language:provideHover");

		expect(Calls).toHaveLength(1);

		expect(Calls[0].params[0]).toEqual({
			context: { includeDeclaration: true },

			position: { character: 4, line: 2 },

			requestId: expect.any(String),

			uri: "file:///a.ts",
		});

		expect(Result.contents).toEqual([{ value: "hover text" }]);

		expect(Token.onCancellationRequested).toHaveBeenCalledTimes(1);

		const Cancels = MethodCalls(Invoke, "language:cancelRequest");

		expect(Cancels).toHaveLength(1);

		expect(Cancels[0].params[0].requestId).toBe(
			Calls[0].params[0].requestId,
		);
	});

	it("forwards semantic-token previousResultId only for the cached result id", async () => {
		InstallFakeDOM();

		const { Registries, Services } = BuildServices();

		InstallFakeServices(Services);

		const Invoke = vi.fn(async (Command: string, Args?: any) => {
			if (Command !== "MountainIPCInvoke") return undefined;

			if (Args?.method === "language:provideSemanticTokens") {
				return { _providerHandle: 7, data: [1, 2], id: 3 };
			}

			if (
				Args?.method === "language:provideDocumentRangeSemanticTokens"
			) {
				return { _providerHandle: 9, data: [4, 5], id: 0 };
			}

			return undefined;
		});

		await InstallLanguageFeatures({
			GetServices: () => Services,

			Invoke,
		});

		const Provider =
			Registries["documentSemanticTokensProvider"]!.register.mock
				.calls[0]![1];

		const Model = { uri: { toString: () => "file:///a.ts" } };

		expect(
			(
				await Provider.provideDocumentSemanticTokens(
					Model,

					undefined,

					TokenOf(),
				)
			).resultId,
		).toBe("7:3");

		const FullCalls = MethodCalls(Invoke, "language:provideSemanticTokens");

		expect(FullCalls[0].params[0].uri).toBe("file:///a.ts");

		expect(FullCalls[0].params[0].previousResultId).toBeUndefined();

		await Provider.provideDocumentSemanticTokens(Model, "7:3", TokenOf());

		expect(
			MethodCalls(Invoke, "language:provideSemanticTokens")[1].params[0]
				.previousResultId,
		).toBe("3");

		await Provider.provideDocumentSemanticTokens(Model, "8:3", TokenOf());

		expect(
			MethodCalls(Invoke, "language:provideSemanticTokens")[2].params[0]
				.previousResultId,
		).toBeUndefined();

		const RangeProvider =
			Registries["documentRangeSemanticTokensProvider"]!.register.mock
				.calls[0]![1];

		const Range = {
			endColumn: 3,

			endLineNumber: 2,

			startColumn: 1,

			startLineNumber: 1,
		};

		await RangeProvider.provideDocumentRangeSemanticTokens(
			Model,

			Range,

			TokenOf(),
		);

		const RangeCalls = MethodCalls(
			Invoke,

			"language:provideDocumentRangeSemanticTokens",
		);

		expect(RangeCalls[0].params[0]).toMatchObject({
			range: {
				end: { character: 2, line: 1 },

				start: { character: 0, line: 0 },
			},

			uri: "file:///a.ts",
		});

		expect(RangeCalls[0].params[0].previousResultId).toBeUndefined();

		await RangeProvider.provideDocumentRangeSemanticTokens(
			Model,

			Range,

			TokenOf(),
		);

		expect(
			MethodCalls(
				Invoke,

				"language:provideDocumentRangeSemanticTokens",
			)[1].params[0].previousResultId,
		).toBe("0");
	});

	it("inflates compressed completion DTOs and stamps the provider handle", async () => {
		InstallFakeDOM();

		const { Registries, Services } = BuildServices();

		InstallFakeServices(Services);

		const Invoke = vi.fn(async (Command: string, Args?: any) => {
			if (Command !== "MountainIPCInvoke") return undefined;

			if (Args?.method === "language:provideCompletions") {
				return {
					_providerHandle: 3,

					items: [
						{
							a: "foo",

							b: 1,

							c: "detail",

							h: "bar",

							x: 5,
						},
					],
				};
			}

			return undefined;
		});

		await InstallLanguageFeatures({
			GetServices: () => Services,

			Invoke,
		});

		const Result = await Registries[
			"completionProvider"
		]!.register.mock.calls[0]![1].provideCompletionItems(
			{ uri: { toString: () => "file:///a.ts" } },

			{ column: 1, lineNumber: 1 },

			{ triggerCharacter: ".", triggerKind: 1 },

			TokenOf(),
		);

		expect(
			MethodCalls(Invoke, "language:provideCompletions")[0].params[0]
				.position,
		).toEqual({ character: 0, line: 0 });

		expect(Result.incomplete).toBe(false);

		expect(Result.suggestions).toHaveLength(1);

		expect(Result.suggestions[0]).toMatchObject({
			_id: 5,

			_providerHandle: 3,

			detail: "detail",

			insertText: "bar",

			kind: 1,

			label: "foo",
		});
	});

	it("inflates the real upstream compressed suggest result DTO", async () => {
		InstallFakeDOM();

		const { Registries, Services } = BuildServices();

		InstallFakeServices(Services);

		const InsertRange = {
			endColumn: 3,

			endLineNumber: 1,

			startColumn: 1,

			startLineNumber: 1,
		};

		const ReplaceRange = {
			endColumn: 4,

			endLineNumber: 1,

			startColumn: 1,

			startLineNumber: 1,
		};

		const Invoke = vi.fn(async (Command: string, Args?: any) => {
			if (Command !== "MountainIPCInvoke") return undefined;

			if (Args?.method === "language:provideCompletions") {
				// Shape returned by `ExtHostLanguageFeatures.$provideCompletionItems`
				// after Mountain's `RecordAndAnnotate`: `a` default ranges,
				// `b` completions, `c` isIncomplete, `d` duration, `x` cache id.
				return {
					_providerHandle: 7,

					a: { insert: InsertRange, replace: ReplaceRange },

					b: [
						{
							a: "alpha",

							b: 2,

							c: "detail",

							e: "a",

							f: "alpha",

							g: true,

							h: "alpha(",

							i: 4,

							j: ReplaceRange,

							k: ".,;",

							l: [],

							m: [1],

							n: "ident",

							o: "cmd.id",

							p: ["arg"],

							x: [12, 0],
						},

						{
							a: { detail: "fn", label: "beta" },

							b: 3,

							x: [12, 1],
						},
					],

					c: true,

					d: 4,

					x: 12,
				};
			}

			return undefined;
		});

		await InstallLanguageFeatures({
			GetServices: () => Services,

			Invoke,
		});

		const Result = await Registries[
			"completionProvider"
		]!.register.mock.calls[0]![1].provideCompletionItems(
			{ uri: { toString: () => "file:///a.ts" } },

			{ column: 4, lineNumber: 2 },

			{ triggerCharacter: ".", triggerKind: 1 },

			TokenOf(),
		);

		expect(
			MethodCalls(Invoke, "language:provideCompletions")[0].params[0],
		).toMatchObject({
			context: { triggerCharacter: ".", triggerKind: 1 },

			position: { character: 3, line: 1 },

			uri: "file:///a.ts",
		});

		expect(Result.incomplete).toBe(true);

		expect(Result.suggestions).toHaveLength(2);

		expect(Result.suggestions[0]).toMatchObject({
			_id: [12, 0],

			_providerHandle: 7,

			additionalTextEdits: [],

			command: { arguments: ["ident"], id: "cmd.id", title: "" },

			commitCharacters: [".", ",", ";"],

			detail: "detail",

			filterText: "alpha",

			insertText: "alpha(",

			insertTextRules: 4,

			kind: 2,

			label: "alpha",

			preselect: true,

			range: ReplaceRange,

			sortText: "a",

			tags: [1],
		});

		expect(Result.suggestions[1]).toMatchObject({
			_id: [12, 1],

			_providerHandle: 7,

			insertText: "beta",

			kind: 3,

			label: { detail: "fn", label: "beta" },

			range: { insert: InsertRange, replace: ReplaceRange },
		});

		expect(Result.dispose).toBeTypeOf("function");

		Result.dispose();

		expect(MethodCalls(Invoke, "language:releaseCompletionItems")).toEqual([
			{
				method: "language:releaseCompletionItems",

				params: [{ handle: 7, id: 12 }],
			},
		]);
	});

	it("queries workspace symbols and revives their URIs", async () => {
		InstallFakeDOM();

		const { Services, Workspace } = BuildServices();

		InstallFakeServices(Services);

		const Invoke = vi.fn(async (Command: string, Args?: any) => {
			if (Command !== "MountainIPCInvoke") return undefined;

			if (Args?.method === "language:provideWorkspaceSymbols") {
				return {
					_providerHandle: 4,

					cacheId: "cache-1",

					symbols: [
						{
							location: {
								uri: { $mid: 1, path: "/a.ts", scheme: "file" },
							},

							name: "Symbol",
						},
					],
				};
			}

			return undefined;
		});

		await InstallLanguageFeatures({
			GetServices: () => Services,

			Invoke,
		});

		const Symbols =
			await Workspace.register.mock.calls[0]![0].provideWorkspaceSymbols(
				{ query: "sym" },

				TokenOf(),
			);

		expect(
			MethodCalls(Invoke, "language:provideWorkspaceSymbols")[0]
				.params[0],
		).toMatchObject({
			query: "sym",

			requestId: expect.any(String),
		});

		expect(Symbols).toHaveLength(1);

		expect(Symbols[0]._providerHandle).toBe(4);

		expect(Symbols[0].location.uri.path).toBe("/a.ts");
	});

	it("retries once on cel:services-ready when no registry is exposed", async () => {
		const { Document, Window } = InstallFakeDOM();

		const Services: Record<string, unknown> = {};

		InstallFakeServices(Services);

		const Invoke = vi.fn(async () => ({}));

		await InstallLanguageFeatures({
			GetServices: () => Services,

			Invoke,
		});

		const HoverRegistry = { register: vi.fn() };

		Services["LanguageFeatures"] = { hoverProvider: HoverRegistry };

		Window.Dispatch("cel:services-ready", undefined);

		expect(HoverRegistry.register).toHaveBeenCalledTimes(1);

		expect(HoverRegistry.register.mock.calls[0]![0]).toEqual({
			exclusive: false,

			language: "*",
		});

		expect(Window.Listeners.has("cel:services-ready")).toBe(false);
	});

	it("Services.d.ts declares the 32 registry fields and Rest exposes the workspace registry", () => {
		expect(ServicesSource).toContain(
			"LanguageFeatures?: CelLanguageFeaturesServiceLike;",
		);

		expect(ServicesSource).toContain(
			"WorkspaceSymbolProviderRegistry?: CelWorkspaceSymbolProviderRegistryLike;",
		);

		expect(ServicesSource).toContain(
			"interface CelWorkspaceSymbolProviderRegistryLike {",
		);

		expect(ServicesSource).toMatch(
			/register\(Provider: unknown\): \{\s*dispose\(\): void;\s*\};/,
		);

		expect(
			Array.from(
				(
					/interface CelLanguageFeaturesServiceLike \{([\s\S]*?)\n\}/.exec(
						ServicesSource,
					)?.[1] ?? ""
				).matchAll(
					/^\t([A-Za-z0-9]+Provider)\?: CelLanguageFeatureRegistryLike;/gm,
				),
			)
				.map((Match) => Match[1]!)
				.sort(),
		).toEqual([...RegistryFields].sort());

		expect(AccessorSource).toContain(
			'import { WorkspaceSymbolProviderRegistry } from "../contrib/search/common/search.js";',
		);

		expect(AccessorSource).toContain(
			"WorkspaceSymbolProviderRegistry: WorkspaceSymbolProviderRegistry,",
		);
	});
});

describe("inline completions installer behavior", () => {
	it("forwards provide, preserves identifiers/flags and relays unification state", async () => {
		const { Window } = InstallFakeDOM();

		const Register = vi.fn();

		const InlineRegistry = { register: Register };

		const Unification = {
			onDidStateChange: vi.fn(),

			state: { codeUnification: true },
		};

		const Services: Record<string, unknown> = {
			InlineCompletionsUnification: Unification,

			LanguageFeatures: { inlineCompletionsProvider: InlineRegistry },
		};

		InstallFakeServices(Services);

		const Invoke = vi.fn(async (Command: string, Args?: any) => {
			if (Command !== "MountainIPCInvoke") return undefined;

			if (Args?.method === "language:provideInlineCompletions") {
				return {
					_providerHandle: 4,

					commands: [{ command: "listcmd", title: "List" }],

					enableForwardStability: true,

					items: [
						{
							_providerHandle: 4,

							command: { command: "itemcmd", title: "Item" },

							idx: 0,

							insertText: "foo",

							isSnippet: true,

							pid: 7,
						},
					],

					keepOnSelectionChange: true,

					pid: 7,

					suppressSuggestions: true,
				};
			}

			return undefined;
		});

		await InstallInlineCompletions({
			GetServices: () => Services,

			Invoke,
		});

		expect(Register).toHaveBeenCalledWith(
			{ exclusive: false, language: "*" },

			expect.any(Object),
		);

		const Provider = Register.mock.calls[0]![1];

		const Result = await Provider.provideInlineCompletions(
			{ uri: { toString: () => "file:///a.ts" } },

			{ column: 5, lineNumber: 3 },

			{ selectedSuggestionInfo: { text: "x" }, triggerKind: 1 },

			TokenOf(),
		);

		const Calls = MethodCalls(Invoke, "language:provideInlineCompletions");

		expect(Calls[0].params[0]).toMatchObject({
			context: {
				requestId: expect.any(String),

				selectedSuggestionInfo: { text: "x" },

				triggerKind: 1,
			},

			position: { character: 4, line: 2 },

			requestId: expect.any(String),

			uri: "file:///a.ts",
		});

		expect(Calls[0].params[0].context.requestId).toBe(
			Calls[0].params[0].requestId,
		);

		expect(Result._pid).toBe(7);

		expect(Result._providerHandle).toBe(4);

		expect(Result.enableForwardStability).toBe(true);

		expect(Result.suppressSuggestions).toBe(true);

		expect(Result.keepOnSelectionChange).toBe(true);

		expect(Result.commands).toEqual([
			{
				command: {
					command: "listcmd",
					id: "listcmd",
					title: "List",
				},
				icon: undefined,
			},
		]);

		expect(Result.items[0]).toMatchObject({
			_idx: 0,

			_pid: 7,

			_providerHandle: 4,

			command: { command: "itemcmd", id: "itemcmd", title: "Item" },

			insertText: { snippet: "foo" },
		});

		Provider.disposeInlineCompletions(Result, { kind: "other" });

		expect(
			MethodCalls(Invoke, "language:freeInlineCompletionsList")[0]
				.params[0],
		).toEqual({
			handle: 4,

			pid: 7,

			reason: { kind: "other" },
		});

		Provider.handleItemDidShow(Result, Result.items[0], "foo");

		expect(
			MethodCalls(Invoke, "language:handleInlineCompletionDidShow")[0]
				.params[0],
		).toEqual({
			handle: 4,

			idx: 0,

			pid: 7,

			updatedInsertText: "foo",
		});

		const UnificationCalls = Invoke.mock.calls.filter(
			([Command, Args]) =>
				Command === "MountainIPCInvoke" &&
				Args?.method === "cocoon:notify" &&
				Args?.params?.[0] ===
					"ExtHostLanguageFeatures$acceptInlineCompletionsUnificationState",
		);

		expect(UnificationCalls).toHaveLength(1);

		expect(UnificationCalls[0]![1].params[1]).toEqual({
			codeUnification: true,
		});

		Unification.state = { codeUnification: false };

		Unification.onDidStateChange.mock.calls[0]![0]();

		expect(
			Invoke.mock.calls.filter(
				([Command, Args]) =>
					Command === "MountainIPCInvoke" &&
					Args?.method === "cocoon:notify" &&
					Args?.params?.[0] ===
						"ExtHostLanguageFeatures$acceptInlineCompletionsUnificationState",
			),
		).toHaveLength(2);

		Window.Dispatch("cel:inline-completions:unification-state", {
			state: { codeUnification: "dom" },
		});

		expect(
			Invoke.mock.calls.filter(
				([Command, Args]) =>
					Command === "MountainIPCInvoke" &&
					Args?.method === "cocoon:notify" &&
					Args?.params?.[0] ===
						"ExtHostLanguageFeatures$acceptInlineCompletionsUnificationState",
			),
		).toHaveLength(3);
	});

	it("registers no language-feature or inline-completion provider under native extension-host RPC", async () => {
		const Global = globalThis as unknown as {
			__LAND_EXTHOST_NATIVE_RPC__?: unknown;
		};

		const Original = Global.__LAND_EXTHOST_NATIVE_RPC__;

		Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

		try {
			InstallFakeDOM();

			const { Registries, Services } = BuildServices();

			InstallFakeServices(Services);

			const Invoke = vi.fn(async () => ({}));

			await InstallLanguageFeatures({
				GetServices: () => Services,

				Invoke,
			});

			await InstallInlineCompletions({
				GetServices: () => Services,

				Invoke,
			});

			// Stock MainThreadLanguageFeatures owns all 35 registrations and all
			// nine emit* refresh events through Cocoon's raw relay. The wildcard
			// providers are an explicit non-native fallback only.
			for (const Field of [
				"hoverProvider",

				"completionProvider",

				"definitionProvider",

				"documentSymbolProvider",

				"inlineCompletionsProvider",
			]) {
				expect(
					Registries[Field]!.register,

					Field,
				).not.toHaveBeenCalled();
			}

			expect(Services.WorkspaceSymbolProviderRegistry).toBeDefined();

			expect(
				(Services.WorkspaceSymbolProviderRegistry as any).register,
			).not.toHaveBeenCalled();

			expect(
				(Services.CallHierarchyProviderRegistry as any).register,
			).not.toHaveBeenCalled();

			expect(
				(Services.TypeHierarchyProviderRegistry as any).register,
			).not.toHaveBeenCalled();
		} finally {
			if (Original === undefined)
				delete Global.__LAND_EXTHOST_NATIVE_RPC__;
			else Global.__LAND_EXTHOST_NATIVE_RPC__ = Original;
		}
	});

	it("makes stock MainThreadLanguageFeatures the single owner of every provider and refresh event", () => {
		// All 35 registration rows are StockRenderer: under native RPC Cocoon
		// raw-relays them to the stock MainThreadLanguageFeatures, so the Sky
		// wildcard providers are a non-native fallback only.
		expect(SkyLanguageFeatureProviderRows.length).toBe(33);

		for (const Row of SkyLanguageFeatureProviderRows) {
			expect(Row.Owner, Row.Wire).toBe("StockRenderer");

			expect(Row.RegistryKey.length, Row.Wire).toBeGreaterThan(0);

			expect(Row.Provide.length, Row.Wire).toBeGreaterThan(0);

			expect(Array.isArray(Row.Parameters), Row.Wire).toBe(true);

			expect(
				Row.Guard === null || typeof Row.Guard.Condition === "string",

				Row.Wire,
			).toBe(true);
		}

		// Inline completions live outside ProviderRows but are the same stock
		// registration family.
		expect(
			SkyBridgeMethodRows[
				"MainThreadLanguageFeaturesShape/$registerInlineCompletionsSupport"
			]?.Owner,
		).toBe("StockRenderer");

		// All nine provider-refresh events are StockRenderer void rows, so the
		// raw relay refreshes the stock providers directly. No Mountain or Sky
		// emit arm is needed (and none exists); a second Sky provider would be
		// stale, which is why the native gate skips it.
		for (const Method of [
			"emitCodeLensEvent",

			"emitDocumentRangeSemanticTokensEvent",

			"emitDocumentSemanticTokensEvent",

			"emitFoldingRangeEvent",

			"emitInlayHintsEvent",

			"emitInlineCompletionModelInfoChange",

			"emitInlineCompletionProviderOptionsChange",

			"emitInlineCompletionsChange",

			"emitInlineValuesEvent",
		]) {
			const Row =
				SkyBridgeMethodRows[
					`MainThreadLanguageFeaturesShape/$${Method}`
				];

			expect(Row, Method).toBeDefined();

			expect(Row!.Owner, Method).toBe("StockRenderer");

			expect(Row!.ReturnType, Method).toBe("void");
		}
	});

	it("keeps the wildcard providers as the explicit non-native fallback", async () => {
		const Global = globalThis as unknown as {
			__LAND_EXTHOST_NATIVE_RPC__?: unknown;
		};

		const Original = Global.__LAND_EXTHOST_NATIVE_RPC__;

		Global.__LAND_EXTHOST_NATIVE_RPC__ = false;

		try {
			InstallFakeDOM();

			const { Registries, Services } = BuildServices();

			InstallFakeServices(Services);

			const Invoke = vi.fn(async () => ({}));

			await InstallLanguageFeatures({
				GetServices: () => Services,

				Invoke,
			});

			await InstallInlineCompletions({
				GetServices: () => Services,

				Invoke,
			});

			expect(Registries["hoverProvider"]!.register).toHaveBeenCalledTimes(
				1,
			);

			expect(
				Registries["inlineCompletionsProvider"]!.register,
			).toHaveBeenCalledTimes(1);
		} finally {
			if (Original === undefined)
				delete Global.__LAND_EXTHOST_NATIVE_RPC__;
			else Global.__LAND_EXTHOST_NATIVE_RPC__ = Original;
		}
	});
});

describe("native extension-host RPC bridge install", () => {
	it("runs the language-feature and inline-completion installers from InstallSkyBridge without registering wildcard providers", async () => {
		const Global = globalThis as unknown as {
			__LAND_EXTHOST_NATIVE_RPC__?: unknown;
		};

		const Original = Global.__LAND_EXTHOST_NATIVE_RPC__;

		Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

		const { Window } = InstallFakeDOM();

		const { Registries, Services } = BuildServices();

		InstallFakeServices(Services);

		InstallFakeTauri(async () => undefined);

		try {
			const { default: InstallSkyBridge } =
				await import("../Source/Function/Sky/Bridge/Function/InstallSkyBridge.js");

			await InstallSkyBridge();

			// Give the fire-and-forget language installers a turn to settle.
			await new Promise((Resolve) => setTimeout(Resolve, 50));

			for (const Field of [
				"hoverProvider",

				"completionProvider",

				"definitionProvider",

				"documentSymbolProvider",

				"inlineCompletionsProvider",
			]) {
				expect(
					Registries[Field]!.register,

					Field,
				).not.toHaveBeenCalled();
			}
		} finally {
			(Window as any).__CEL_SKY_BRIDGE_CLEANUP__?.();

			if (Original === undefined)
				delete Global.__LAND_EXTHOST_NATIVE_RPC__;
			else Global.__LAND_EXTHOST_NATIVE_RPC__ = Original;

			InstallFakeServices(null);
		}
	}, 20000);
});

describe("document symbol outline readiness", () => {
	it("retries a transient null reply until real symbols arrive", async () => {
		InstallFakeDOM();

		const { Registries, Services } = BuildServices();

		InstallFakeServices(Services);

		const Symbols = [
			{ kind: 4, name: ".foo", range: {}, selectionRange: {} },

			{ kind: 4, name: "body", range: {}, selectionRange: {} },
		];

		let SymbolCalls = 0;

		const Invoke = vi.fn(async (Command: string, Args?: any) => {
			if (Command !== "MountainIPCInvoke") return undefined;

			if (Args?.method === "language:provideDocumentSymbols") {
				SymbolCalls += 1;

				return SymbolCalls === 1 ? null : Symbols;
			}

			return undefined;
		});

		await InstallLanguageFeatures({
			GetServices: () => Services,

			Invoke,
		});

		const Result = await Registries[
			"documentSymbolProvider"
		]!.register.mock.calls[0]![1].provideDocumentSymbols(
			{ uri: { toString: () => "file:///style.css" } },

			TokenOf(),
		);

		expect(SymbolCalls).toBe(2);

		expect(Result.map((Each: any) => Each.name)).toEqual([".foo", "body"]);
	});

	it("stops retrying when the outline token is cancelled", async () => {
		InstallFakeDOM();

		const { Registries, Services } = BuildServices();

		InstallFakeServices(Services);

		const Token = TokenOf();

		let SymbolCalls = 0;

		const Invoke = vi.fn(async (Command: string, Args?: any) => {
			if (Command !== "MountainIPCInvoke") return undefined;

			if (Args?.method === "language:provideDocumentSymbols") {
				SymbolCalls += 1;

				Token.isCancellationRequested = true;

				return null;
			}

			return undefined;
		});

		await InstallLanguageFeatures({
			GetServices: () => Services,

			Invoke,
		});

		const Result = await Registries[
			"documentSymbolProvider"
		]!.register.mock.calls[0]![1].provideDocumentSymbols(
			{ uri: { toString: () => "file:///style.css" } },

			Token,
		);

		expect(SymbolCalls).toBe(1);

		expect(Result).toEqual([]);
	});

	it("registers wildcard providers through the unified ownership ledger and reinstalls idempotently", async () => {
		InstallFakeDOM();

		const First = BuildServices();

		InstallFakeServices(First.Services);

		await InstallLanguageFeatures({
			GetServices: () => First.Services,

			Invoke: vi.fn(async () => ({})),
		});

		expect(
			GlobalProviderRegistrationBroker.Contains(
				"language-provider",

				"identifier:registry:hoverProvider",
			),
		).toBe(true);

		expect(
			GlobalProviderRegistrationBroker.Owner(
				"language-provider",

				"identifier:registry:hoverProvider",
			),
		).toBe("Sky/Bridge");

		const Second = BuildServices();

		InstallFakeServices(Second.Services);

		await InstallLanguageFeatures({
			GetServices: () => Second.Services,

			Invoke: vi.fn(async () => ({})),
		});

		// Same-owner Replace keeps a bridge re-install idempotent: the fresh
		// registries still receive their providers.
		expect(
			Second.Registries["hoverProvider"]!.register,
		).toHaveBeenCalledTimes(1);

		expect(
			GlobalProviderRegistrationBroker.CurrentGeneration(),
		).toBeGreaterThan(1);
	});
});

describe("Mountain language-feature bridge ownership", () => {
	it("routes every language channel through the generated key table and reads requestId for cancellation", () => {
		const InvokeSource = Read(
			"Element/Mountain/Configuration/Source/IPC/WindServiceHandlers/DispatchMatch/Invoke/MountainIPCInvoke.rs",
		);

		const RouteSource = Read(
			"Element/Mountain/Configuration/Source/IPC/WindServiceHandlers/ExtensionManagement/LanguageFeatures/Routing/Route.rs",
		);

		const KeysSource = Read(
			"Element/Mountain/Configuration/Generated/Fact/Keys.rs",
		);

		// The LanguageFeatures route is the only owner of language:* provider
		// channels; no duplicate hierarchy/linked-editing Cocoon forward arm
		// remains after it (the tier-gate arm above is the only other one).
		const Matches = InvokeSource.indexOf(
			"LanguageFeatures::Routing::Matches::Fn(command)",
		);

		expect(Matches).toBeGreaterThan(-1);

		expect(
			InvokeSource.slice(Matches).includes(
				'forward_to_cocoon!("language"',
			),
		).toBe(false);

		// language:cancelRequest reads the exact key Sky sends and the
		// LanguageFeatures payload binder reads.
		const Cancel = InvokeSource.indexOf(
			"Vocabulary::IPC::Language::Cancel_Request::Const",
		);

		expect(Cancel).toBeGreaterThan(-1);

		const CancelArm = InvokeSource.slice(Cancel, Cancel + 1200);

		expect(CancelArm).toContain('Child("requestId")');

		expect(CancelArm).not.toContain('Child("requestID")');

		// The generated key table equals the channels Route.rs handles.
		const RouteChannels = [
			...new Set(RouteSource.match(/"language:[A-Za-z0-9]+"/g) ?? []),
		].sort();

		const KeyStart = KeysSource.indexOf("pub mod LanguageFeatureChannels");

		const KeyEnd = KeysSource.indexOf("\npub mod ", KeyStart + 1);

		const KeySection = KeysSource.slice(
			KeyStart,

			KeyEnd === -1 ? undefined : KeyEnd,
		);

		const KeyChannels = [
			...new Set(KeySection.match(/"language:[A-Za-z0-9]+"/g) ?? []),
		].sort();

		expect(RouteChannels.length).toBeGreaterThan(0);

		expect(KeyChannels).toEqual(RouteChannels);
	});
});
