/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/InstallLanguageFeatures.ts: registers the non-native fallback wildcard language-feature providers.
 *
 * @module Bridge/InstallLanguageFeatures/Function/InstallLanguageFeatures
 */

import { SkyLanguageFeaturesAdapter } from "../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";
import { OnServicesReady } from "../../ServiceReadiness.js";
import CallHierarchyProvider from "../Provider/CallHierarchyProvider.js";
import TypeHierarchyProvider from "../Provider/TypeHierarchyProvider.js";
import WorkspaceSymbolProvider from "../Provider/WorkspaceSymbolProvider.js";
import type LanguageFeatureDependencies from "../Type/LanguageFeatureDependencies.js";
import ProviderImplementations from "../Value/ProviderImplementations.js";
import CreateLanguageFeatureRuntime from "./CreateLanguageFeatureRuntime.js";
import RefreshMetadata from "./Metadata/RefreshMetadata.js";
import DisposeRegistrations from "./Register/DisposeRegistrations.js";
import ResolveProviders from "./Register/ResolveProviders.js";
import TryRegisterAll from "./Register/TryRegisterAll.js";

/** Register the non-native fallback wildcard providers; native RPC yields to stock. */
export default async (
	Dependencies: LanguageFeatureDependencies,
): Promise<void> => {
	const { GetServices, Invoke, RegisterCleanup } = Dependencies;

	/** Stock `MainThreadLanguageFeatures` owns every provider under native RPC. */
	const NativeExtensionHostOwnsLanguageFeatures =
		SkyLanguageFeaturesAdapter.NativeExtensionHostOwns();

	if (NativeExtensionHostOwnsLanguageFeatures) return;

	const Runtime = CreateLanguageFeatureRuntime({ GetServices, Invoke });

	const Implementations = ProviderImplementations(Runtime);

	const Providers = ResolveProviders(Implementations);

	for (const [Key, Provider] of Providers) {
		Runtime.ProviderLookup[Key] = Provider;
	}

	const WorkspaceSymbol = WorkspaceSymbolProvider(Runtime);

	const CallHierarchy = CallHierarchyProvider(Runtime);

	const TypeHierarchy = TypeHierarchyProvider(Runtime);

	if (
		!TryRegisterAll(
			Runtime,

			Providers,

			WorkspaceSymbol,

			CallHierarchy,

			TypeHierarchy,
		)
	) {
		OnServicesReady(() => {
			TryRegisterAll(
				Runtime,

				Providers,

				WorkspaceSymbol,

				CallHierarchy,

				TypeHierarchy,
			);

			void RefreshMetadata(Runtime);
		});
	} else {
		void RefreshMetadata(Runtime);
	}

	const Dispose = (): void => DisposeRegistrations(Runtime);

	if (typeof RegisterCleanup === "function") {
		RegisterCleanup(Dispose);
	} else if (typeof window !== "undefined") {
		window.addEventListener("pagehide", Dispose, { once: true });
	}
};
