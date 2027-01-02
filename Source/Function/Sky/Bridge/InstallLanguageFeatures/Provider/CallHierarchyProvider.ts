/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/CallHierarchyProvider.ts: call-hierarchy provider preserving extHost session/item fields and handle stamping.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/CallHierarchyProvider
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

/**
 * Call-hierarchy provider. Roots and traversed items keep the extHost
 * `_sessionId`/`_itemId` fields and carry `_providerHandle` so the next
 * traversal and the session release address the right provider.
 */
export default (Runtime: LanguageFeatureRuntime) => ({
	prepareCallHierarchy: async (
		Model: any,

		Position: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return undefined;

		const Response = await InvokeFeature(
			Runtime,

			"language:prepareCallHierarchy",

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

						"language:releaseCallHierarchy",

						ProviderHandle,

						Item?._sessionId,
					);
				}
			},

			roots: Roots,
		};
	},

	provideIncomingCalls: async (Item: any, Token: any) => {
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

				"language:provideCallHierarchyIncomingCalls",

				{ handle: Handle, itemId: ItemID, sessionId: SessionID },

				Token,
			),
		).map((Call: any) => ({
			from: WithHandle(ReviveUris(Runtime, Call?.from), Handle),

			fromRanges: Array.isArray(Call?.fromRanges) ? Call.fromRanges : [],
		}));
	},

	provideOutgoingCalls: async (Item: any, Token: any) => {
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

				"language:provideCallHierarchyOutgoingCalls",

				{ handle: Handle, itemId: ItemID, sessionId: SessionID },

				Token,
			),
		).map((Call: any) => ({
			fromRanges: Array.isArray(Call?.fromRanges) ? Call.fromRanges : [],

			to: WithHandle(ReviveUris(Runtime, Call?.to), Handle),
		}));
	},
});
