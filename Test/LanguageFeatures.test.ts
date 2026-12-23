/**
 * # Sky/Test/LanguageFeatures.test.ts: static wiring gate for wildcard Monaco language-feature providers
 *
 * @module Test/LanguageFeatures
 *
 * ## Contract
 *
 * - `InstallLanguageFeatures` registers a wildcard (`{ exclusive: false,
 *   language: "*" }`) provider for every registry it exposes: the 28
 *   `ILanguageFeaturesService` registries plus the separate workspace-symbol
 *   registry.
 * - Every provider forwards through `MountainIPCInvoke` on the
 *   `language:provide*` / `language:prepareRename` channels, converts
 *   Monaco's one-based positions to the zero-based wire shape, and sends a
 *   `requestId` that `language:cancelRequest` can cancel.
 * - Results revive `$mid` URIs, completions inflate the compressed suggest DTO
 *   letter keys, colors normalize arrays, and semantic tokens convert to
 *   `Uint32Array`.
 * - When no provider registry (`LanguageFeatures`, the separate
 *   workspace-symbol registry or the hierarchy registries) is exposed the
 *   installer retries once on `cel:services-ready`; `Bridge.ts` imports the
 *   installer and treats it as non-fatal.
 * - `Services.d.ts` types `LanguageFeatures` as `CelLanguageFeaturesServiceLike`
 *   with all 32 workbench registry fields plus the separate
 *   `WorkspaceSymbolProviderRegistry` (`CelWorkspaceSymbolProviderRegistryLike`,
 *   whose `register(provider)` takes one argument).
 * - Workspace symbols reach workbench quick open: `CELExposeAccessor` exposes
 *   `WorkspaceSymbolProviderRegistry` from
 *   `vs/workbench/contrib/search/common/search.js` on `__CEL_SERVICES__`, and
 *   the installer registers `WorkspaceSymbolProvider` through the
 *   provider-only `register(provider)`. State machine:
 *   `ProviderRegistered -> Query -> Reply` (`provideWorkspaceSymbols`
 *   invokes `language:provideWorkspaceSymbols`, revives URIs and stamps
 *   `_providerHandle`; the workbench's `getWorkspaceSymbols` returns the
 *   symbols to quick open).
 * - The installer relays inline-completion unification state from
 *   `InlineCompletionsUnification` (`InlineCompletionsUnificationService`) to
 *   Cocoon as `ExtHostLanguageFeatures$acceptInlineCompletionsUnificationState`
 *   on install and on every `onDidStateChange`, plus the
 *   `cel:inline-completions:unification-state` DOM event.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Static source inspection only; it does not execute the providers or the
 *   workbench.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(LandRoot, Relative), "utf8");

const InstallerSource = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures.ts",
);

const InlineCompletionsSource = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallInlineCompletions.ts",
);

const BridgeSource = Read("Element/Sky/Source/Function/Sky/Bridge.ts");

const ServicesSource = Read(
	"Element/Sky/Source/Function/Sky/Bridge/Services.d.ts",
);

const AccessorSource = Read(
	"Element/Rest/Configuration/Source/Rewrite/Program/Payload/CELExposeAccessor.ts",
);

const ProviderRegistries = [
	"hoverProvider",

	"completionProvider",

	"definitionProvider",

	"typeDefinitionProvider",

	"declarationProvider",

	"implementationProvider",

	"referenceProvider",

	"documentSymbolProvider",

	"codeActionProvider",

	"codeLensProvider",

	"documentFormattingEditProvider",

	"documentRangeFormattingEditProvider",

	"onTypeFormattingEditProvider",

	"renameProvider",

	"inlayHintsProvider",

	"foldingRangeProvider",

	"documentSemanticTokensProvider",

	"documentRangeSemanticTokensProvider",

	"signatureHelpProvider",

	"selectionRangeProvider",

	"linkedEditingRangeProvider",

	"documentHighlightProvider",

	"linkProvider",

	"colorProvider",

	"inlineValuesProvider",

	"evaluatableExpressionProvider",

	"newSymbolNamesProvider",

	"structuralDiffProvider",
];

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

const Channels = [
	"language:provideHover",

	"language:provideCompletions",

	"language:provideDefinition",

	"language:provideTypeDefinition",

	"language:provideDeclaration",

	"language:provideImplementation",

	"language:provideReferences",

	"language:provideDocumentSymbols",

	"language:provideCodeActions",

	"language:provideCodeLenses",

	"language:provideDocumentFormattingEdits",

	"language:provideDocumentRangeFormattingEdits",

	"language:provideOnTypeFormattingEdits",

	"language:provideRenameEdits",

	"language:prepareRename",

	"language:provideInlayHints",

	"language:provideFoldingRanges",

	"language:provideSemanticTokens",

	"language:provideDocumentRangeSemanticTokens",

	"language:provideSignatureHelp",

	"language:provideSelectionRanges",

	"language:provideLinkedEditingRanges",

	"language:provideDocumentHighlights",

	"language:provideDocumentLinks",

	"language:provideDocumentColors",

	"language:provideInlineValues",

	"language:provideEvaluatableExpression",

	"language:provideNewSymbolNames",

	"language:provideStructuralDiff",

	"language:provideWorkspaceSymbols",

	"language:cancelRequest",
];

describe("wildcard Monaco language-feature install", () => {
	it("Bridge imports and runs the installer non-fatally", () => {
		expect(BridgeSource).toContain(
			'await import("./Bridge/InstallLanguageFeatures.js")',
		);

		expect(BridgeSource).toContain("GetServices, Invoke: invoke");

		expect(BridgeSource).toContain(
			"/* non-fatal: language features won't work but boot is unaffected */",
		);
	});

	it("registers every wildcard provider registry", () => {
		expect(InstallerSource).toContain(
			'const Selector = { exclusive: false, language: "*" };',
		);

		for (const Registry of ProviderRegistries) {
			expect(InstallerSource, Registry).toContain(`"${Registry}"`);
		}

		expect(InstallerSource).toContain(
			"RegisterProvider(WorkspaceSymbolRegistry, WorkspaceSymbolProvider);",
		);

		expect(InstallerSource).toContain("provideWorkspaceSymbols");
	});

	it("exposes the workspace symbol registry for workbench quick open", () => {
		expect(AccessorSource).toContain(
			'import { WorkspaceSymbolProviderRegistry } from "../contrib/search/common/search.js";',
		);

		expect(AccessorSource).toContain(
			"WorkspaceSymbolProviderRegistry: WorkspaceSymbolProviderRegistry,",
		);

		expect(InstallerSource).toContain("const WorkspaceSymbolRegistry =");

		expect(InstallerSource).toContain(
			"RegisterProvider(WorkspaceSymbolRegistry, WorkspaceSymbolProvider);",
		);

		expect(InstallerSource).toContain("Registry.register(Provider);");

		expect(InstallerSource).toContain(
			"Workspace-symbol state machine: `ProviderRegistered`",
		);
	});

	it("queries workspace symbols and returns them to quick open", () => {
		for (const Token of [
			"language:provideWorkspaceSymbols",

			"language:resolveWorkspaceSymbol",

			"language:releaseWorkspaceSymbols",

			'ArrayOf(Response, "symbols")',

			"LastWorkspaceSymbolCacheId = Response.cacheId;",

			"resolveWorkspaceSymbol: async (Symbol: any, Token: any)",
		]) {
			expect(InstallerSource, Token).toContain(Token);
		}

		expect(InstallerSource).not.toContain(
			"Register(Services.WorkspaceSymbolProviderRegistry",
		);
	});

	it("Services.d.ts declares the workbench language-feature registries", () => {
		expect(ServicesSource).toContain(
			"LanguageFeatures?: CelLanguageFeaturesServiceLike;",
		);

		expect(ServicesSource).toContain(
			"WorkspaceSymbolProviderRegistry?: CelWorkspaceSymbolProviderRegistryLike;",
		);

		expect(ServicesSource).toContain(
			"interface CelWorkspaceSymbolProviderRegistryLike {",
		);

		expect(ServicesSource).toContain(
			"register(Provider: unknown): { dispose(): void };",
		);

		const Block =
			/interface CelLanguageFeaturesServiceLike \{([\s\S]*?)\n\}/.exec(
				ServicesSource,
			)?.[1] ?? "";

		const Declared = Array.from(
			Block.matchAll(
				/^\t([A-Za-z0-9]+Provider)\?: CelLanguageFeatureRegistryLike;/gm,
			),
		).map((Match) => Match[1]!);

		expect(Declared.sort()).toEqual([...RegistryFields].sort());

		for (const Registry of ProviderRegistries) {
			expect(RegistryFields, Registry).toContain(Registry);
		}
	});

	it("forwards every feature over the Mountain IPC bridge", () => {
		for (const Channel of Channels) {
			expect(InstallerSource, Channel).toContain(`"${Channel}"`);
		}

		expect(InstallerSource).toContain('Invoke("MountainIPCInvoke"');
	});

	it("converts positions to zero-based and wires cancellation", () => {
		expect(InstallerSource).toContain(
			"line: Math.max(0, (Position?.lineNumber ?? 1) - 1),",
		);

		expect(InstallerSource).toContain(
			"character: Math.max(0, (Position?.column ?? 1) - 1),",
		);

		expect(InstallerSource).toContain("requestId: RequestId");

		expect(InstallerSource).toContain(
			"if (TokenAny?.isCancellationRequested) return null;",
		);

		expect(InstallerSource).toContain("TokenAny?.onCancellationRequested");

		expect(InstallerSource).toContain("Subscription?.dispose?.()");
	});

	it("normalizes results for Monaco", () => {
		expect(InstallerSource).toContain("URI.revive(Candidate)");

		expect(InstallerSource).toContain("const Compressed =");

		expect(InstallerSource).toContain("const InflateCompletionItem =");

		expect(InstallerSource).toContain("const NormalizeColor =");

		expect(InstallerSource).toContain("const NormalizeSemanticTokens =");

		expect(InstallerSource).toContain("Uint32Array.from");

		expect(InstallerSource).toContain("const NormalizeCompletions =");
	});

	it("retries once when the services bag is not ready", () => {
		expect(InstallerSource).toContain(
			'window.addEventListener(\n\t\t\t"cel:services-ready",',
		);

		expect(InstallerSource).toContain("{ once: true }");

		expect(InstallerSource).toContain("return Registered > 0;");

		expect(InstallerSource).toContain(
			"RegisterProvider(WorkspaceSymbolRegistry, WorkspaceSymbolProvider);",
		);
	});

	it("relays inline-completion unification state to Cocoon", () => {
		for (const Token of [
			"InlineCompletionsUnification",

			"InlineCompletionsUnificationService",

			"ExtHostLanguageFeatures$acceptInlineCompletionsUnificationState",

			"onDidStateChange",

			"cel:inline-completions:unification-state",
		]) {
			expect(InlineCompletionsSource, Token).toContain(Token);
		}
	});

	it("inline completions forward the annotated reply", () => {
		for (const Marker of [
			'const Response = (await Invoke("MountainIPCInvoke", {',

			"const RawItems = Array.isArray(Response?.items)",

			"commands?: unknown[]",

			"enableForwardStability",

			"suppressSuggestions",

			"keepOnSelectionChange",
		]) {
			expect(InlineCompletionsSource, Marker).toContain(Marker);
		}
	});
});
