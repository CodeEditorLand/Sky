/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Normalize/WithHandle.ts: stamps `_providerHandle` onto an item, keeping an existing value.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Normalize/WithHandle
 */

import { SkyLanguageFeaturesAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";

/** Stamps `_providerHandle` onto an item, keeping an existing value. */
export default (Item: any, Handle: number | undefined): any => {
	if (
		Handle === undefined ||
		Item === null ||
		typeof Item !== "object" ||
		Array.isArray(Item)
	) {
		return Item;
	}

	return {
		...Item,
		_providerHandle:
			SkyLanguageFeaturesAdapter.DecodeProviderHandle(Item) ?? Handle,
	};
};
