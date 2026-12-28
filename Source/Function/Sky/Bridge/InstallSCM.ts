import { HostInvoke } from "../../Polyfill/Host.js";

import {
	DecodeBridgeEnvelope,
	SkyBridgeHandleMap,
	SkySCMAdapter,
} from "../../../Generated/Bridge/SkyBridgeAdapters.js";

import { IsNativeExtensionHostRPC } from "./NativeExtensionHostRPC.js";

import { Relay } from "./Relay.js";

import { CreateServiceGate } from "./ServiceReadiness.js";

/**
 * # Sky/Source/Function/Sky/Bridge/InstallSCM.ts: diagnostic SCM bridge between Mountain events and Sky consumers
 *
 * @module Bridge/InstallSCM
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: registers handlers for `sky://scm/register`, `registerGroup`, `unregister`, `updateGroup`, `provider/changed` and the round-trip `sky://scm/command` channel.
 * - `MUST` relay every SCM payload as a DOM `CustomEvent` on `cel:scm:*`.
 * - Native ownership: `SkySCMAdapter.NativeProviderOwnsRepository` is derived from the generated `MainThreadSCMShape` ownership row (`Split`) and is always true. Upstream `MainThreadSCM` owns the workbench providers, groups, resources, input box and commands; this installer never registers a competing `ISCMProvider`. It only relays the diagnostic `cel:scm:*` DOM events and answers every round-trip `ResolveUIRequest` (provider registration/update/unregister replies with `true`, commands with the quick-diff relay result or `null`).
 * - SCM payloads received before `__CEL_SERVICES__.SCM`/`URI`/`Emitter` exist are queued in arrival order through the shared `ServiceReadiness` gate (`cel:services-ready`/`cel:workbench-ready` plus a bounded retry), so the `sky:replay-events` pass keeps its relay ordering after a renderer reload.
 * - Quick-diff relays: `registerQuickDiffProvider` and `unregisterQuickDiffProvider` keep their `cel:scm:quickDiff:*` DOM events. Under native extension-host RPC (`IsNativeExtensionHostRPC()` and `SkySCMAdapter.NativeExtensionHostOwnsQuickDiff`), upstream `MainThreadQuickDiff` owns the `IQuickDiffService` registration and Sky only relays. In a non-native shell the legacy `IQuickDiffService` contributed-provider adapter remains as a fallback and calls `cocoon:request` `quickDiff.provideOriginalResource`. `createSourceControlDiffInformation`/`disposeSourceControlDiffInformation` are relay-only.
 * - Round-trip payloads carrying `RequestIdentifier` MUST be answered with `ResolveUIRequest` so Mountain's awaited main-thread SCM calls settle.
 * - `MUST NOT` throw when a workbench service is missing; failures fall back to the DOM relay path (mechanism: `try`/`catch`).
 *
 * ## Limits
 *
 * - The former shim `ISCMProvider` body (provider observables, group/resource state, repository watchers, input-box/selection notifications, history/artifact revival and the `sky://scm/command` shim operations) was unreachable behind `SkySCMAdapter.NativeProviderOwnsRepository` and was deleted. The stock renderer owns that behavior; do not reintroduce a second provider here.
 * - Quick-diff contributed-provider registration is best-effort in the non-native fallback: when `IQuickDiffService` is unavailable the installer still relays `cel:scm:quickDiff:*` DOM events but no workbench provider is registered. Contributed-provider selectors are forwarded as received from the ext host.
 * - Quick-diff registrations are typed through `CelQuickDiffServiceLike` (Services.d.ts) and retained as `{ dispose?: () => void }`.
 *
 * Because: the stock workbench SCM viewlet is populated by upstream `MainThreadSCM`, while DOM events keep Sky-side consumers decoupled from Tauri.
 */

/**
 * Register the diagnostic SCM relays and quick-diff fallback.
 */
export default async (Dependencies: {
	Register: (
		Channel: string,

		Handler: (Payload: any) => void,
	) => Promise<void>;
}): Promise<void> => {
	const { Register } = Dependencies;

	/**
	 * Stock renderer `MainThreadQuickDiff` already receives the raw
	 * `$registerQuickDiffProvider` / `$unregisterQuickDiffProvider` frames
	 * under native RPC and owns the contributed quick-diff registration.
	 * Keep the `cel:scm:quickDiff:*` DOM relays, but do not add a second
	 * provider with the same id to `IQuickDiffService`.
	 */
	const NativeExtensionHostOwnsQuickDiff =
		IsNativeExtensionHostRPC() &&
		SkySCMAdapter.NativeExtensionHostOwnsQuickDiff;

	// Resolve one Mountain `SendUserInterfaceRequest` round-trip. The bridge
	// installer is not passed `ResolveUIRequest` from Bridge.ts, so invoke the
	// same command through the host seam directly; failures are non-fatal because the DOM
	// CustomEvent relay below still carries the payload.
	const ResolveUIRequest = (
		RequestIdentifier: string | undefined,

		Result: unknown,
	): void => {
		if (!RequestIdentifier) return;

		const Call = HostInvoke();

		if (Call) {
			void Call<void>("ResolveUIRequest", {
				RequestID: RequestIdentifier,

				Result,
			}).catch(() => {});
		}
	};

	// Sends one `cocoon:request` through Mountain's generic reverse bridge and
	// returns the ext-host reply. Failures resolve `undefined` so the quick-diff
	// fallback resolves no original resource.
	const CocoonRequest = async (
		Method: string,

		Payload: unknown,
	): Promise<any> => {
		try {
			const Call = HostInvoke();

			if (!Call) return undefined;

			return await Call("MountainIPCInvoke", {
				method: "cocoon:request",

				params: [Method, Payload],
			});
		} catch {
			return undefined;
		}
	};

	// Serializes a workbench `URI` into the component object the ext host's
	// `URI.revive` accepts.
	const SerializeURI = (URI: any): any => {
		if (!URI) return undefined;

		try {
			if (typeof URI.toJSON === "function") return URI.toJSON();
		} catch {}

		if (typeof URI === "object") {
			return {
				authority: URI.authority ?? "",

				fragment: URI.fragment ?? "",

				path: URI.path ?? "",

				query: URI.query ?? "",

				scheme: URI.scheme ?? "file",
			};
		}

		return URI;
	};

	const ToURI = (Services: any, Raw: any): any => {
		if (!Raw) return undefined;

		if (typeof Raw === "string") {
			try {
				return Services.URI.parse(Raw);
			} catch {
				return undefined;
			}
		}

		if (typeof Raw === "object") {
			if (typeof Raw.with === "function") return Raw;

			if (typeof Raw.scheme === "string") {
				try {
					return Services.URI.from(Raw);
				} catch {
					return undefined;
				}
			}

			if (typeof Raw.path === "string") {
				try {
					return Services.URI.file(Raw.path);
				} catch {
					return undefined;
				}
			}
		}

		return undefined;
	};

	const SCMQuickDiffProviders = new SkyBridgeHandleMap<number, any>();

	const HandleSCMCommand = (Body: any): any => {
		const Services: any = (globalThis as any).__CEL_SERVICES__;

		if (!Services) return null;

		const Operation = String(Body?.op ?? "");

		switch (Operation) {
			case "registerQuickDiffProvider": {
				const Handle = Number(Body?.handle ?? 0);

				if (NativeExtensionHostOwnsQuickDiff) {
					Relay("cel:scm:quickDiff:register", Body);

					return true;
				}

				// Re-registration under the same handle replaces the earlier
				// contributed provider; dispose it first so the IQuickDiffService
				// registration does not leak.
				try {
					SCMQuickDiffProviders.get(Handle)?.Disposable?.dispose?.();
				} catch {}

				const QuickDiffService: CelQuickDiffServiceLike | undefined =
					Services?.QuickDiff ?? Services?.QuickDiffService;

				const RootURI = Body?.rootUri
					? ToURI(Services, Body.rootUri)
					: undefined;

				let Disposable: CelQuickDiffRegistration | undefined =
					undefined;

				if (
					QuickDiffService &&
					typeof QuickDiffService.addQuickDiffProvider === "function"
				) {
					try {
						Disposable = QuickDiffService.addQuickDiffProvider({
							getOriginalResource: async (uri: any) => {
								const Result = await CocoonRequest(
									"quickDiff.provideOriginalResource",

									{
										handle: Handle,

										uri: SerializeURI(uri),
									},
								);

								if (!Result) return null;

								return ToURI(Services, Result) ?? null;
							},

							id: String(Body?.id ?? `quickDiff${Handle}`),

							kind: "contributed",

							label: String(Body?.label ?? ""),

							rootUri: RootURI,

							selector: Body?.selector,
						});
					} catch {
						Disposable = undefined;
					}
				}

				SCMQuickDiffProviders.set(Handle, { Body, Disposable });

				Relay("cel:scm:quickDiff:register", Body);

				return true;
			}

			case "unregisterQuickDiffProvider": {
				const Handle = Number(Body?.handle ?? 0);

				if (NativeExtensionHostOwnsQuickDiff) {
					Relay("cel:scm:quickDiff:unregister", Body);

					return true;
				}

				try {
					SCMQuickDiffProviders.get(Handle)?.Disposable?.dispose?.();
				} catch {}

				SCMQuickDiffProviders.delete(Handle);

				Relay("cel:scm:quickDiff:unregister", Body);

				return true;
			}

			case "createSourceControlDiffInformation": {
				Relay("cel:scm:quickDiff:createDiffInformation", Body);

				return true;
			}

			case "disposeSourceControlDiffInformation": {
				Relay("cel:scm:quickDiff:disposeDiffInformation", Body);

				return true;
			}

			default:
				return null;
		}
	};

	// ── Services-readiness gate ────────────────────────────────────────────
	// `InstallSkyBridge` runs as soon as the workbench module has been
	// imported, while the workbench's asynchronous `open()` publishes
	// `__CEL_SERVICES__` (through `CELExposeAccessor`) later. On a renderer
	// reload the `sky:replay-events` pass can therefore deliver the retained
	// SCM payloads before `__CEL_SERVICES__.SCM` exists. The shared gate keeps
	// relay ordering and round-trip replies until the workbench SCM services
	// exist, then applies the queue in arrival order.
	const SCMGate = CreateServiceGate<any>({
		GetServices: () => (globalThis as any).__CEL_SERVICES__,

		Ready: (Services) =>
			!!(Services && Services.SCM && Services.URI && Services.Emitter),
	});

	const GatedRegister = async (
		Channel: string,

		Handler: (RawPayload: any) => void,
	): Promise<void> => {
		await Register(Channel, (RawPayload: any) => {
			SCMGate.WhenReady(() => Handler(RawPayload));
		});
	};

	await GatedRegister(SkySCMAdapter.RegisterChannel, (RawPayload: any) => {
		const { Body, RequestIdentifier } = DecodeBridgeEnvelope(RawPayload);

		Relay("cel:scm:register", Body);

		ResolveUIRequest(RequestIdentifier, true);
	});

	await GatedRegister(SkySCMAdapter.RegisterGroupChannel, (RawPayload: any) => {
		const { Body, RequestIdentifier } = DecodeBridgeEnvelope(RawPayload);

		Relay("cel:scm:registerGroup", Body);

		ResolveUIRequest(RequestIdentifier, true);
	});

	await GatedRegister(SkySCMAdapter.UnregisterChannel, (RawPayload: any) => {
		const { Body, RequestIdentifier } = DecodeBridgeEnvelope(RawPayload);

		Relay("cel:scm:unregister", Body);

		ResolveUIRequest(RequestIdentifier, true);
	});

	await GatedRegister(SkySCMAdapter.UpdateGroupChannel, (RawPayload: any) => {
		const { Body, RequestIdentifier } = DecodeBridgeEnvelope(RawPayload);

		Relay("cel:scm:updateGroup", Body);

		ResolveUIRequest(RequestIdentifier, true);
	});

	// `sky://scm/command` carries the main-thread SCM operations that have no
	// dedicated channel. Provider/group/resource/input-box/history/artifact
	// operations are owned by upstream `MainThreadSCM`; only the quick-diff
	// relay (and its non-native contributed-provider fallback) remains here.
	await GatedRegister(SkySCMAdapter.CommandChannel, (RawPayload: any) => {
		const { Body, RequestIdentifier } = DecodeBridgeEnvelope(RawPayload);

		let Result: any = null;

		try {
			Result = HandleSCMCommand(Body);
		} catch {
			Result = null;
		}

		Relay("cel:scm:command", Body);

		ResolveUIRequest(RequestIdentifier, Result ?? null);
	});

	// `sky://scm/provider/changed` is a diagnostic relay: upstream
	// `MainThreadSCM` updates the live provider's input box and observables.
	await GatedRegister(SkySCMAdapter.ProviderChangedChannel, (RawPayload: any) => {
		const { Body: Payload, RequestIdentifier } = DecodeBridgeEnvelope(RawPayload);

		Relay("cel:scm:provider:changed", Payload);

		ResolveUIRequest(RequestIdentifier, true);
	});
};
