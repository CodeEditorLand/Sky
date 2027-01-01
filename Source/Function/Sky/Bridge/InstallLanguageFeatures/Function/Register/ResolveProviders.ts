/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Register/ResolveProviders.ts: derives the provider list from the generated adapter rows.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Register/ResolveProviders
 */

import {
	SkyLanguageFeaturesAdapter,
	type SkyLanguageFeatureRegistryKey,
} from "../../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";

/**
 * The provider list itself derives from the generated adapter rows; inline
 * implementations are attached by RegistryKey so a policy row without an
 * implementation is not registered.
 */
export default (
	ProviderImplementations: Array<[SkyLanguageFeatureRegistryKey, any]>,
): Array<readonly [SkyLanguageFeatureRegistryKey, any]> => {
	const ImplementationByKey = new Map<SkyLanguageFeatureRegistryKey, any>(
		ProviderImplementations,
	);

	return SkyLanguageFeaturesAdapter.ProviderRows.flatMap((Row) => {
		const Implementation = ImplementationByKey.get(Row.RegistryKey);

		return Implementation === undefined
			? []
			: [[Row.RegistryKey, Implementation] as const];
	});
};
