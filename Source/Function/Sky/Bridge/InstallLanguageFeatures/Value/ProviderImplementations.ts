/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Value/ProviderImplementations.ts: inline wildcard provider implementations keyed by registry name.
 *
 * @module Bridge/InstallLanguageFeatures/Value/ProviderImplementations
 */

import type { SkyLanguageFeatureRegistryKey } from "../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";
import CodeActionProvider from "../Provider/CodeActionProvider.js";
import CodeLensProvider from "../Provider/CodeLensProvider.js";
import ColorProvider from "../Provider/ColorProvider.js";
import CompletionProvider from "../Provider/CompletionProvider.js";
import DeclarationProvider from "../Provider/DeclarationProvider.js";
import DefinitionProvider from "../Provider/DefinitionProvider.js";
import DocumentDropEditProvider from "../Provider/DocumentDropEditProvider.js";
import DocumentFormattingEditProvider from "../Provider/DocumentFormattingEditProvider.js";
import DocumentHighlightProvider from "../Provider/DocumentHighlightProvider.js";
import DocumentPasteEditProvider from "../Provider/DocumentPasteEditProvider.js";
import DocumentRangeFormattingEditProvider from "../Provider/DocumentRangeFormattingEditProvider.js";
import DocumentRangeSemanticTokensProvider from "../Provider/DocumentRangeSemanticTokensProvider.js";
import DocumentSemanticTokensProvider from "../Provider/DocumentSemanticTokensProvider.js";
import DocumentSymbolProvider from "../Provider/DocumentSymbolProvider.js";
import EvaluatableExpressionProvider from "../Provider/EvaluatableExpressionProvider.js";
import FoldingRangeProvider from "../Provider/FoldingRangeProvider.js";
import HoverProvider from "../Provider/HoverProvider.js";
import ImplementationProvider from "../Provider/ImplementationProvider.js";
import InlayHintsProvider from "../Provider/InlayHintsProvider.js";
import InlineValuesProvider from "../Provider/InlineValuesProvider.js";
import LinkedEditingRangeProvider from "../Provider/LinkedEditingRangeProvider.js";
import LinkProvider from "../Provider/LinkProvider.js";
import MultiDocumentHighlightProvider from "../Provider/MultiDocumentHighlightProvider.js";
import NewSymbolNamesProvider from "../Provider/NewSymbolNamesProvider.js";
import OnTypeFormattingEditProvider from "../Provider/OnTypeFormattingEditProvider.js";
import ReferenceProvider from "../Provider/ReferenceProvider.js";
import RenameProvider from "../Provider/RenameProvider.js";
import SelectionRangeProvider from "../Provider/SelectionRangeProvider.js";
import SignatureHelpProvider from "../Provider/SignatureHelpProvider.js";
import StructuralDiffProvider from "../Provider/StructuralDiffProvider.js";
import TypeDefinitionProvider from "../Provider/TypeDefinitionProvider.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Inline wildcard provider implementations keyed by registry name. */
export default (
	Runtime: LanguageFeatureRuntime,
): Array<[SkyLanguageFeatureRegistryKey, any]> => [
	["hoverProvider", HoverProvider(Runtime)],

	["completionProvider", CompletionProvider(Runtime)],

	["definitionProvider", DefinitionProvider(Runtime)],

	["typeDefinitionProvider", TypeDefinitionProvider(Runtime)],

	["declarationProvider", DeclarationProvider(Runtime)],

	["implementationProvider", ImplementationProvider(Runtime)],

	["referenceProvider", ReferenceProvider(Runtime)],

	["documentSymbolProvider", DocumentSymbolProvider(Runtime)],

	["codeActionProvider", CodeActionProvider(Runtime)],

	["codeLensProvider", CodeLensProvider(Runtime)],

	["documentFormattingEditProvider", DocumentFormattingEditProvider(Runtime)],

	[
		"documentRangeFormattingEditProvider",
		DocumentRangeFormattingEditProvider(Runtime),
	],

	["onTypeFormattingEditProvider", OnTypeFormattingEditProvider(Runtime)],

	["renameProvider", RenameProvider(Runtime)],

	["inlayHintsProvider", InlayHintsProvider(Runtime)],

	["foldingRangeProvider", FoldingRangeProvider(Runtime)],

	["documentSemanticTokensProvider", DocumentSemanticTokensProvider(Runtime)],

	[
		"documentRangeSemanticTokensProvider",
		DocumentRangeSemanticTokensProvider(Runtime),
	],

	["signatureHelpProvider", SignatureHelpProvider(Runtime)],

	["selectionRangeProvider", SelectionRangeProvider(Runtime)],

	["linkedEditingRangeProvider", LinkedEditingRangeProvider(Runtime)],

	["documentHighlightProvider", DocumentHighlightProvider(Runtime)],

	["multiDocumentHighlightProvider", MultiDocumentHighlightProvider(Runtime)],

	["linkProvider", LinkProvider(Runtime)],

	["colorProvider", ColorProvider(Runtime)],

	["documentDropEditProvider", DocumentDropEditProvider(Runtime)],

	["documentPasteEditProvider", DocumentPasteEditProvider(Runtime)],

	["inlineValuesProvider", InlineValuesProvider(Runtime)],

	["evaluatableExpressionProvider", EvaluatableExpressionProvider(Runtime)],

	["newSymbolNamesProvider", NewSymbolNamesProvider(Runtime)],

	["structuralDiffProvider", StructuralDiffProvider(Runtime)],
];
