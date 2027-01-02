/**
 * # Sky/Test/LspHoverFix/Function/BuildServices.ts: builds the fake language-feature registries and services bag used by the installers.
 *
 * @module Test/LspHoverFix/Function/BuildServices
 */

import { vi } from "vitest";

import { CreateFakeURI } from "../../FakeBridge.js";

/** Build the fake language-feature registries and services bag used by the installers. */
export default (): {
	Registries: Record<string, { register: ReturnType<typeof vi.fn> }>;

	Services: Record<string, unknown>;
} => {
	const Registries: Record<string, { register: ReturnType<typeof vi.fn> }> =
		{};

	const RegistryFields = [
		"hoverProvider",

		"completionProvider",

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

	for (const Field of RegistryFields) {
		Registries[Field] = { register: vi.fn() };
	}

	const Services: Record<string, unknown> = {
		CallHierarchyProviderRegistry: { register: vi.fn() },

		LanguageFeatures: Registries,

		TypeHierarchyProviderRegistry: { register: vi.fn() },

		URI: CreateFakeURI(),

		WorkspaceSymbolProviderRegistry: { register: vi.fn() },
	};

	return { Registries, Services };
};
