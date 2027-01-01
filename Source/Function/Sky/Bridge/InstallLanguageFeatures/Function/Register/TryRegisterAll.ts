/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Register/TryRegisterAll.ts: registers every provider whose registry is exposed.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Register/TryRegisterAll
 */

import { GlobalProviderRegistrationBroker } from "@codeeditorland/common/Generated/ProviderRegistration/ProviderRegistration.js";

import {
	SkyLanguageFeaturesAdapter,
	type SkyLanguageFeatureRegistryKey,
} from "../../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { RecordEffect } from "@codeeditorland/common/Target/Function/EffectLedger.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import type LanguageFeatureRuntime from "../../Type/LanguageFeatureRuntime.js";

/** Register every provider whose registry is exposed. */
export default (
	Runtime: LanguageFeatureRuntime,

	Providers: Array<readonly [SkyLanguageFeatureRegistryKey, any]>,

	WorkspaceSymbolProvider: any,

	CallHierarchyProvider: any,

	TypeHierarchyProvider: any,
): boolean => {
	const Services = (Runtime.GetServices() as any) ?? {};

	const LanguageFeatures = ReadCelService<any>(
		CelServiceKey.LanguageFeatures,
		Services,
	);

	const CallHierarchyRegistry =
		ReadCelService<any>(
			CelServiceKey.CallHierarchyProviderRegistry,
			Services,
		) ??
		ReadCelService<any>(CelServiceKey.callHierarchyProvider, Services) ??
		LanguageFeatures?.callHierarchyProvider;

	const TypeHierarchyRegistry =
		ReadCelService<any>(
			CelServiceKey.TypeHierarchyProviderRegistry,
			Services,
		) ??
		ReadCelService<any>(CelServiceKey.typeHierarchyProvider, Services) ??
		LanguageFeatures?.typeHierarchyProvider;

	let Registered = 0;

	/** Registers on a selector-keyed `LanguageFeatureRegistry`. */
	const Register = (
		Registry: any,

		Provider: any,

		RegistryKey: string,
	): void => {
		if (!Registry || typeof Registry.register !== "function") return;

		const Accepted =
			GlobalProviderRegistrationBroker.ReplaceLanguageFeature(
				`registry:${RegistryKey}`,

				"Sky/Bridge",
			);

		if (!Accepted.Ok) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`provider registration refused key=${RegistryKey} code=${Accepted.Refusal.Code} message=${Accepted.Refusal.Message}`,

				{
					Source: "InstallLanguageFeatures/Function/Register/TryRegisterAll.ts",
					Tag: "language-features",
				},
			);

			return;
		}

		try {
			const Registration = Registry.register(Runtime.Selector, Provider);

			if (Registration && typeof Registration.dispose === "function")
				Runtime.Registrations.push(Registration);

			// Runtime effect ledger: one ProviderRegistered effect per
			// accepted registration, correlated by the provider handle
			// (else a sequence key).
			const Handle =
				Provider?._providerHandle ??
				Provider?.providerHandle ??
				Provider?.handle ??
				Provider?.id;

			const ProviderID = String(
				Handle ?? `language-features:${Registered}`,
			);

			RecordEffect("ProviderRegistered", {
				id: ProviderID,

				requestId: ProviderID,
			});

			Registered += 1;
		} catch {
			GlobalProviderRegistrationBroker.ReleaseLanguageFeature(
				`registry:${RegistryKey}`,
			);

			/* registration may throw if the service is torn down */
		}
	};

	/**
	 * Registers on a provider-only registry (`WorkspaceSymbolProviderRegistry`):
	 * `register(provider)` takes the provider as its only argument, so the
	 * selector-keyed `Register` above would register the selector object
	 * instead of the provider.
	 */
	const RegisterProvider = (
		Registry: any,

		Provider: any,

		RegistryKey: string,
	): void => {
		if (!Registry || typeof Registry.register !== "function") return;

		const Accepted =
			GlobalProviderRegistrationBroker.ReplaceLanguageFeature(
				`registry:${RegistryKey}`,

				"Sky/Bridge",
			);

		if (!Accepted.Ok) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`provider registration refused key=${RegistryKey} code=${Accepted.Refusal.Code} message=${Accepted.Refusal.Message}`,

				{
					Source: "InstallLanguageFeatures/Function/Register/TryRegisterAll.ts",
					Tag: "language-features",
				},
			);

			return;
		}

		try {
			const Registration = Registry.register(Provider);

			if (Registration && typeof Registration.dispose === "function")
				Runtime.Registrations.push(Registration);

			const ProviderID = String(
				Provider?._providerHandle ??
					Provider?.providerHandle ??
					Provider?.handle ??
					Provider?.id ??
					`language-features-provider:${Registered}`,
			);

			RecordEffect("ProviderRegistered", {
				id: ProviderID,

				requestId: ProviderID,
			});

			Registered += 1;
		} catch {
			GlobalProviderRegistrationBroker.ReleaseLanguageFeature(
				`registry:${RegistryKey}`,
			);

			/* registration may throw if the service is torn down */
		}
	};

	const ProvidersByKey = new Map<SkyLanguageFeatureRegistryKey, any>(
		Providers,
	);

	for (const Row of SkyLanguageFeaturesAdapter.ProviderRows) {
		const Provider = ProvidersByKey.get(Row.RegistryKey);

		if (Provider)
			Register(
				LanguageFeatures?.[Row.RegistryKey],

				Provider,

				Row.RegistryKey,
			);
	}

	RegisterProvider(
		ReadCelService<any>(
			CelServiceKey.WorkspaceSymbolProviderRegistry,
			Services,
		),

		WorkspaceSymbolProvider,

		"workspaceSymbolProvider",
	);

	Register(
		CallHierarchyRegistry,

		CallHierarchyProvider,

		"callHierarchyProvider",
	);

	Register(
		TypeHierarchyRegistry,

		TypeHierarchyProvider,

		"typeHierarchyProvider",
	);

	return Registered > 0;
};
