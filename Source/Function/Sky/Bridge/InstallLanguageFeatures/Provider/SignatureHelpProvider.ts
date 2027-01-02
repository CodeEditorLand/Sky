/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/SignatureHelpProvider.ts: wildcard signature-help provider forwarding `language:provideSignatureHelp`.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/SignatureHelpProvider
 */

import { SkyLanguageFeaturesAdapter } from "../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";
import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ReleaseItem from "../Function/Invoke/ReleaseItem.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import Position0 from "../Function/Normalize/Position0.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard signature-help provider forwarding `language:provideSignatureHelp`. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideSignatureHelp: async (
		Model: any,

		Position: any,

		Token: any,

		Context: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return undefined;

		const Response = await InvokeFeature(
			Runtime,

			"language:provideSignatureHelp",

			{
				context: Context ?? {},

				position: Position0(Position),

				uri: URI,
			},

			Token,
		);

		if (!Response) return undefined;

		const ProviderHandle =
			SkyLanguageFeaturesAdapter.DecodeProviderHandle(Response);

		return {
			dispose: () => {
				ReleaseItem(
					Runtime,

					"language:releaseSignatureHelp",

					ProviderHandle,

					Response.id,
				);
			},

			value: Response,
		};
	},

	signatureHelpRetriggerCharacters: [","],

	signatureHelpTriggerCharacters: ["(", ",", "<"],
});
