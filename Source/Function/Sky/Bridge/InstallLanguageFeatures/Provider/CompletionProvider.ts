/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/CompletionProvider.ts: wildcard completion provider forwarding `language:provideCompletions` and resolving compressed suggest items.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/CompletionProvider
 */

import { SkyLanguageFeaturesAdapter } from "../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";
import InflateCompletionItem from "../Function/Completion/InflateCompletionItem.js";
import NormalizeCompletions from "../Function/Completion/NormalizeCompletions.js";
import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ResolveItem from "../Function/Invoke/ResolveItem.js";
import MergeDefined from "../Function/Normalize/MergeDefined.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import Position0 from "../Function/Normalize/Position0.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard completion provider forwarding `language:provideCompletions` and resolving compressed suggest items. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideCompletionItems: async (
		Model: any,

		Position: any,

		Context: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return { incomplete: false, suggestions: [] };

		return NormalizeCompletions(
			Runtime,

			await InvokeFeature(
				Runtime,

				"language:provideCompletions",

				{
					context: {
						triggerCharacter: Context?.triggerCharacter,

						triggerKind: Context?.triggerKind ?? 0,
					},

					position: Position0(Position),

					token: null,

					uri: URI,
				},

				Token,
			),
		);
	},

	resolveCompletionItem: async (Item: any, Token: any) => {
		const Handle = SkyLanguageFeaturesAdapter.DecodeProviderHandle(Item);

		const ID = Item?._id ?? Item?.x;

		if (Handle === undefined || ID === undefined) return Item;

		const Response = await ResolveItem(
			Runtime,

			"language:resolveCompletionItem",

			Handle,

			"id",

			ID,

			Token,
		);

		if (!Response) return Item;

		const Inflated = InflateCompletionItem(
			Response,

			Item.range,

			Handle,
		);

		if (!Inflated) return Item;

		return MergeDefined(Item, Inflated);
	},

	triggerCharacters: [".", "/", '"', "'", "@", "#", "<", ":"],
});
