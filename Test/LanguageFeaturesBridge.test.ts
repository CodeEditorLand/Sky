/**
 * # Sky/Test/LanguageFeaturesBridge.test.ts: static wiring gate for the workbench language-feature providers.
 *
 * @module Test/LanguageFeaturesBridge
 *
 * ## Contract
 *
 * - `Services.d.ts declares the workbench language-feature registries`:
 *   `CelLanguageFeaturesServiceLike` carries all 32
 *   `ILanguageFeaturesService` registry fields used by the workbench, and the
 *   service bag exposes `LanguageFeatures` plus
 *   `WorkspaceSymbolProviderRegistry`.
 * - `InstallLanguageFeatures registers every wildcard provider`: the
 *   `Providers` table has the 28 registries from `InstallLanguageFeatures.ts`,
 *   each key is a declared registry, and every registration goes through
 *   `LanguageFeatures[Key].register(Selector, Provider)`.
 * - `every provider forwards through MountainIPCInvoke`: the installer sends
 *   the 31 `language:*` wires (`language:provide*`, `language:prepareRename`
 *   and `language:cancelRequest`) with a unique `requestId`.
 * - `Bridge.ts installs the language-feature bridge non-fatally`: `Bridge.ts`
 *   imports `InstallLanguageFeatures.js` and passes `GetServices`/`Invoke`.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Static source inspection only; it does not execute the bridge or the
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

const ServicesSource = Read(
	"Element/Sky/Source/Function/Sky/Bridge/Services.d.ts",
);

const BridgeSource = Read("Element/Sky/Source/Function/Sky/Bridge.ts");

/** The workbench `ILanguageFeaturesService` registry fields. */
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

/** The wildcard providers registered by `InstallLanguageFeatures`. */
const ExpectedProviders = [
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

/** The `language:*` wires the installer invokes. */
const ExpectedMethods = [
	"language:cancelRequest",
	"language:prepareRename",
	"language:provideCodeActions",
	"language:provideCodeLenses",
	"language:provideCompletions",
	"language:provideDeclaration",
	"language:provideDefinition",
	"language:provideDocumentColors",
	"language:provideDocumentFormattingEdits",
	"language:provideDocumentHighlights",
	"language:provideDocumentLinks",
	"language:provideDocumentRangeFormattingEdits",
	"language:provideDocumentRangeSemanticTokens",
	"language:provideDocumentSymbols",
	"language:provideEvaluatableExpression",
	"language:provideFoldingRanges",
	"language:provideHover",
	"language:provideImplementation",
	"language:provideInlayHints",
	"language:provideInlineValues",
	"language:provideLinkedEditingRanges",
	"language:provideNewSymbolNames",
	"language:provideOnTypeFormattingEdits",
	"language:provideReferences",
	"language:provideRenameEdits",
	"language:provideSelectionRanges",
	"language:provideSemanticTokens",
	"language:provideSignatureHelp",
	"language:provideStructuralDiff",
	"language:provideTypeDefinition",
	"language:provideWorkspaceSymbols",
];

const Unique = (Values: string[]): string[] =>
	Array.from(new Set(Values)).sort();

describe("Sky language-feature bridge", () => {
	it("Services.d.ts declares the workbench language-feature registries", () => {
		expect(ServicesSource).toContain(
			"LanguageFeatures?: CelLanguageFeaturesServiceLike;",
		);

		expect(ServicesSource).toContain(
			"WorkspaceSymbolProviderRegistry?: CelLanguageFeatureRegistryLike;",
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

		expect(Unique(Declared)).toEqual(Unique(RegistryFields));
	});

	it("InstallLanguageFeatures registers every wildcard provider", () => {
		const Block =
			/const Providers: Array<\[string, any\]> = \[([\s\S]*?)\n\t\];/.exec(
				InstallerSource,
			)?.[1] ?? "";

		const Providers = Array.from(
			Block.matchAll(/\[\s*"([A-Za-z0-9]+Provider)",/g),
		).map((Match) => Match[1]!);

		expect(Providers).toEqual(ExpectedProviders);

		for (const Provider of Providers) {
			expect(RegistryFields, Provider).toContain(Provider);
		}

		expect(InstallerSource).toContain(
			'const Selector = { exclusive: false, language: "*" };',
		);

		expect(InstallerSource).toContain(
			"const LanguageFeatures = Services.LanguageFeatures;",
		);

		expect(InstallerSource).toContain(
			"Register(LanguageFeatures[Key], Provider);",
		);

		expect(InstallerSource).toContain(
			"Register(Services.WorkspaceSymbolProviderRegistry, WorkspaceSymbolProvider);",
		);

		expect(InstallerSource).toContain('"cel:services-ready"');

		expect(InstallerSource).toContain(
			'if (!TryRegisterAll() && typeof window !== "undefined")',
		);
	});

	it("every provider forwards through MountainIPCInvoke", () => {
		const Methods = Unique(
			Array.from(
				InstallerSource.matchAll(/"language:[A-Za-z0-9-]+"/g),
			).map((Match) => Match[0].slice(1, -1)),
		);

		expect(Methods).toEqual(ExpectedMethods);

		expect(InstallerSource).toContain('Invoke("MountainIPCInvoke", {');

		expect(InstallerSource).toContain("method: Method,");

		expect(InstallerSource).toContain(
			"params: [{ ...Payload, requestId: RequestId }],",
		);

		expect(InstallerSource).toContain('method: "language:cancelRequest",');

		expect(InstallerSource).toContain("onCancellationRequested");

		expect(InstallerSource).toContain("sky-language-");
	});

	it("Bridge.ts installs the language-feature bridge non-fatally", () => {
		expect(BridgeSource).toContain("./Bridge/InstallLanguageFeatures.js");

		expect(BridgeSource).toContain("ILanguageFeaturesService");

		expect(BridgeSource).toContain("Invoke: invoke");
	});
});
