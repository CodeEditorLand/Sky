/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/StructuralDiffProvider.ts: wildcard structural-diff provider forwarding `language:provideStructuralDiff`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/StructuralDiffProvider
 */

import ModelURI from "../Function/Normalize/ModelURI.js";

import ReviveUris from "../Function/Normalize/ReviveUris.js";

import InvokeFeature from "../Function/Invoke/InvokeFeature.js";

import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard structural-diff provider forwarding `language:provideStructuralDiff`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideStructuralDiff: async (
		OriginalModel: any,

		ModifiedModel: any,

		Context: any,

		Token: any,
	) => {
		const OriginalURI = ModelURI(OriginalModel);

		const ModifiedURI = ModelURI(ModifiedModel);

		if (!OriginalURI || !ModifiedURI) return null;

		return (
			ReviveUris(Runtime,
				await InvokeFeature(Runtime,
					"language:provideStructuralDiff",

					{
						context: Context ?? {},

						modifiedUri: ModifiedURI,

						modifiedVersion:
							ModifiedModel?.getVersionId?.(),

						originalUri: OriginalURI,

						originalVersion:
							OriginalModel?.getVersionId?.(),
					},

					Token,
				),
			) ?? null
		);
	},
});
