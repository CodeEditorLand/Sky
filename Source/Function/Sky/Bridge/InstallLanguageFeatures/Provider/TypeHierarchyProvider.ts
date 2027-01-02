/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/TypeHierarchyProvider.ts: type-hierarchy provider preserving extHost session/item fields and handle stamping.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/TypeHierarchyProvider
 */

import { SkyLanguageFeaturesAdapter } from "../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";
import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ReleaseItem from "../Function/Invoke/ReleaseItem.js";
import ArrayOf from "../Function/Normalize/ArrayOf.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import Position0 from "../Function/Normalize/Position0.js";
import ReviveUris from "../Function/Normalize/ReviveUris.js";
import WithHandle from "../Function/Normalize/WithHandle.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Type-hierarchy provider with the same session/handle stamping. */
export default (Runtime: LanguageFeatureRuntime) => ({
	prepareTypeHierarchy: async (
		Model: any,

		Position: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return undefined;

		const Response = await InvokeFeature(
			Runtime,

			"language:prepareTypeHierarchy",

			{ position: Position0(Position), uri: URI },

			Token,
		);

		const Items = ArrayOf(Response);

		if (Items.length === 0) return undefined;

		const ProviderHandle =
			SkyLanguageFeaturesAdapter.DecodeProviderHandle(Items[0]) ??
			SkyLanguageFeaturesAdapter.DecodeProviderHandle(Response);

		const Roots = Items.map((Item: any) =>
			WithHandle(ReviveUris(Runtime, Item), ProviderHandle),
		);

		return {
			dispose: () => {
				for (const Item of Items) {
					ReleaseItem(
						Runtime,

						"language:releaseTypeHierarchy",

						ProviderHandle,

						Item?._sessionId,
					);
				}
			},

			roots: Roots,
		};
	},

	provideSubtypes: async (Item: any, Token: any) => {
		const Handle = SkyLanguageFeaturesAdapter.DecodeProviderHandle(Item);

		const SessionID = Item?._sessionId;

		const ItemID = Item?._itemId;

		if (
			Handle === undefined ||
			SessionID === undefined ||
			ItemID === undefined
		) {
			return undefined;
		}

		return ArrayOf(
			await InvokeFeature(
				Runtime,

				"language:provideTypeHierarchySubtypes",

				{ handle: Handle, itemId: ItemID, sessionId: SessionID },

				Token,
			),
		).map((Each: any) => WithHandle(ReviveUris(Runtime, Each), Handle));
	},

	provideSupertypes: async (Item: any, Token: any) => {
		const Handle = SkyLanguageFeaturesAdapter.DecodeProviderHandle(Item);

		const SessionID = Item?._sessionId;

		const ItemID = Item?._itemId;

		if (
			Handle === undefined ||
			SessionID === undefined ||
			ItemID === undefined
		) {
			return undefined;
		}

		return ArrayOf(
			await InvokeFeature(
				Runtime,

				"language:provideTypeHierarchySupertypes",

				{ handle: Handle, itemId: ItemID, sessionId: SessionID },

				Token,
			),
		).map((Each: any) => WithHandle(ReviveUris(Runtime, Each), Handle));
	},
});
