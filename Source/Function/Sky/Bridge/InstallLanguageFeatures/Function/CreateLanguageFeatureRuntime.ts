/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/CreateLanguageFeatureRuntime.ts: creates the per-install runtime state and dependency ports.
 *
 * @module Bridge/InstallLanguageFeatures/Function/CreateLanguageFeatureRuntime
 */

import type LanguageFeatureDependencies from "../Type/LanguageFeatureDependencies.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";
import type SemanticTokenState from "../Type/SemanticTokenState.js";

/** Creates the per-install runtime state and dependency ports shared by the provider leaves. */
export default (
	Dependencies: LanguageFeatureDependencies,
): LanguageFeatureRuntime => {
	const Runtime: LanguageFeatureRuntime = {
		GetServices: Dependencies.GetServices,

		Invoke: Dependencies.Invoke,

		LastMetadataRefresh: Number.NEGATIVE_INFINITY,

		MetadataRefresh: undefined,

		ProviderLookup: {},

		Registrations: [],

		Selector: { exclusive: false, language: "*" },

		SemanticTokenHandles: new Map<string, number>(),

		SemanticTokenStates: new Map<string, SemanticTokenState>(),
	};

	return Runtime;
};
