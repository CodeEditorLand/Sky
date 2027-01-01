/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Metadata/ApplyRegistrationMetadata.ts: applies the aggregated Mountain registration metadata to the wildcard providers.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Metadata/ApplyRegistrationMetadata
 */

import KindOf from "../Normalize/KindOf.js";

import KindValueOf from "../Normalize/KindValueOf.js";

import SemanticTokenLegend from "../../Value/SemanticTokenLegend.js";

import type LanguageFeatureRuntime from "../../Type/LanguageFeatureRuntime.js";

/** Applies the aggregated Mountain registration metadata to the wildcard providers. */
export default (Runtime: LanguageFeatureRuntime, Metadata: any): void => {
	if (!Metadata || typeof Metadata !== "object") return;

	const Legend = Metadata.legend;

	if (Legend && typeof Legend === "object") {
		if (
			Array.isArray(Legend.tokenTypes) &&
			Legend.tokenTypes.length > 0
		) {
			SemanticTokenLegend.tokenTypes = Legend.tokenTypes.map(String);
		}

		if (Array.isArray(Legend.tokenModifiers)) {
			SemanticTokenLegend.tokenModifiers =
				Legend.tokenModifiers.map(String);
		}
	}

	const Completion = Metadata.completion;

	if (
		Array.isArray(Completion?.triggerCharacters) &&
		Completion.triggerCharacters.length > 0
	) {
		const Provider = Runtime.ProviderLookup["completionProvider"];

		if (Provider) {
			Provider.triggerCharacters =
				Completion.triggerCharacters.map(String);
		}
	}

	const Signature = Metadata.signatureHelp;

	if (Signature && typeof Signature === "object") {
		const Provider = Runtime.ProviderLookup["signatureHelpProvider"];

		if (Provider) {
			if (
				Array.isArray(Signature.triggerCharacters) &&
				Signature.triggerCharacters.length > 0
			) {
				Provider.signatureHelpTriggerCharacters =
					Signature.triggerCharacters.map(String);
			}

			if (
				Array.isArray(Signature.retriggerCharacters) &&
				Signature.retriggerCharacters.length > 0
			) {
				Provider.signatureHelpRetriggerCharacters =
					Signature.retriggerCharacters.map(String);
			}
		}
	}

	const OnType = Metadata.onTypeFormatting;

	if (
		Array.isArray(OnType?.triggerCharacters) &&
		OnType.triggerCharacters.length > 0
	) {
		const Provider = Runtime.ProviderLookup["onTypeFormattingEditProvider"];

		if (Provider) {
			Provider.autoFormatTriggerCharacters =
				OnType.triggerCharacters.map(String);
		}
	}

	const Drop = Metadata.documentDropEdit;

	if (Drop && typeof Drop === "object") {
		const Provider = Runtime.ProviderLookup["documentDropEditProvider"];

		if (Provider) {
			if (
				Array.isArray(Drop.dropMimeTypes) &&
				Drop.dropMimeTypes.length > 0
			) {
				Provider.dropMimeTypes = Drop.dropMimeTypes.map(String);
			}

			if (Array.isArray(Drop.providedDropKinds)) {
				Provider.providedDropEditKinds = Drop.providedDropKinds.map(
					(Kind: any) => KindOf(Kind),
				);
			}
		}
	}

	const Paste = Metadata.documentPasteEdit;

	if (Paste && typeof Paste === "object") {
		const Provider = Runtime.ProviderLookup["documentPasteEditProvider"];

		if (Provider) {
			if (
				Array.isArray(Paste.copyMimeTypes) &&
				Paste.copyMimeTypes.length > 0
			) {
				Provider.copyMimeTypes = Paste.copyMimeTypes.map(String);
			}

			if (
				Array.isArray(Paste.pasteMimeTypes) &&
				Paste.pasteMimeTypes.length > 0
			) {
				Provider.pasteMimeTypes = Paste.pasteMimeTypes.map(String);
			}

			if (Array.isArray(Paste.providedPasteEditKinds)) {
				Provider.providedPasteEditKinds =
					Paste.providedPasteEditKinds.map((Kind: any) =>
						KindOf(Kind),
					);
			}
		}
	}

	const CodeAction = Metadata.codeAction;

	if (
		Array.isArray(CodeAction?.providedCodeActionKinds) &&
		CodeAction.providedCodeActionKinds.length > 0
	) {
		const Provider = Runtime.ProviderLookup["codeActionProvider"];

		if (Provider) {
			// Upstream `ICodeActionProviderMetadataDto.providedKinds` is
			// `readonly string[]`: the workbench wraps every entry in
			// `new HierarchicalKind(kind)` when it filters providers. A
			// `KindOf` object here becomes `HierarchicalKind.value`, so
			// `other.value.startsWith(...)` throws. Keep strings.
			Provider.providedCodeActionKinds =
				CodeAction.providedCodeActionKinds.map((Kind: any) =>
					KindValueOf(Kind),
				);
		}
	}
};
