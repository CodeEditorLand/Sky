/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallDiagnostics.ts: translates `sky://diagnostics/changed` payloads into `IMarkerService.changeOne` calls.
 *
 * @module Bridge/InstallDiagnostics
 *
 * ## Contract
 *
 * - `InstallDiagnostics({ Register, GetServices, Invoke }) -> Promise<void>`: registers `sky://diagnostics/changed`.
 * - When `IsNativeExtensionHostRPC()` is true, stock renderer `MainThreadDiagnostics` owns extension marker updates: Cocoon's ownership policy relays `$changeMany`/`$clear` raw frames to it and skips Mountain forwarding. The Mountain-origin mirror is therefore disabled for ext-host-shaped owners in native mode; only Mountain-native task problem-matcher owners (`$`-prefixed, e.g. `$tsc`) are still projected into `IMarkerService`. Non-native shells mirror every owner.
 * - For each mirrored entry in `payload.changedURIs`, calls `Markers.changeOne(<owner>, <URI>, <markers>)`, replacing that URI's marker set under the owner; `<URI>` is parsed from a string, kept when it has `.with`, or built with `URI.from`.
 * - Revives `relatedInformation[].resource` values with `URI.revive` / `URI.parse` / `URI.from` before storing so the Problems panel can render the links.
 * - Queues payloads through the shared `ServiceReadiness` gate until `Markers.changeOne` and `URI` exist (woken by `cel:services-ready`/`cel:workbench-ready` and a bounded 50 ms retry) so the `sky:replay-events` diagnostics leg is not dropped when `InstallSkyBridge` runs before the workbench publishes `__CEL_SERVICES__`.
 *
 * ## Limits
 *
 * - A malformed entry is swallowed; the rest of `changedURIs` still applies.
 * - Nothing here opens the Problems panel or changes its `activeFile` filter: markers are only written through `changeOne`, and the panel refreshes from `onMarkerChanged` / `reInitialize()`.
 * - The `Invoke` dependency is accepted but unused.
 * - In native-RPC mode ext-host-shaped owners are intentionally not written here; the `cel:diagnostics:changed` DOM relay still fires from `InstallSkyBridge.Register` after this handler returns.
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { IsNativeExtensionHostRPC } from "./NativeExtensionHostRPC.js";

import { CreateServiceGate } from "./ServiceReadiness.js";

/** Register the diagnostics listener that writes markers through `IMarkerService.changeOne`. */
export default async (Dependencies: {
	Register: (
		Channel: string,

		Handler: (Payload: any) => void,
	) => Promise<void>;

	GetServices: () => {
		Markers?: {
			changeOne(owner: string, uri: unknown, markers: unknown[]): void;

			read(...args: unknown[]): unknown[];
		};

		URI?: {
			parse(value: string): unknown;

			from(components: object): unknown;

			revive?(value: unknown): unknown;
		};

		[key: string]: unknown;
	} | null;

	Invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
}): Promise<void> => {
	const { Register, GetServices } = Dependencies;

	/** Stock `MainThreadDiagnostics` owns ext-host marker updates under native RPC. */
	const NativeExtensionHostOwnsDiagnostics = IsNativeExtensionHostRPC();

	/**
	 * Mountain's own task problem-matcher owners are `$`-prefixed (`$tsc`,
	 * `$eslint`, ...). They have no ext-host collection, so their markers
	 * still need this Mountain-origin projection even when stock owns
	 * extension diagnostics.
	 */
	const IsMountainTaskOwner = (Owner: string): boolean => Owner.startsWith("$");

	/**
	 * Revive each `relatedInformation[].resource` into a real URI; an entry
	 * that cannot be revived is returned unchanged.
	 */
	const ReviveRelatedInformation = (
		RelInfos: unknown[],

		URICtor: any,
	): unknown[] => {
		if (!Array.isArray(RelInfos) || !URICtor) return RelInfos;

		return RelInfos.map((RI: any) => {
			if (!RI || typeof RI !== "object") return RI;

			const Raw = RI.resource;

			if (!Raw) return RI;

			try {
				return {
					...RI,
					resource:
						URICtor.revive?.(Raw) ??
						(typeof Raw === "string"
							? URICtor.parse(Raw)
							: URICtor.from(Raw)),
				};
			} catch {
				return RI;
			}
		});
	};

	// `InstallSkyBridge` can run before `__CEL_SERVICES__` is published, and
	// `sky:replay-events` emits retained diagnostics at that moment. The shared
	// gate queues payloads until the marker service and URI exist instead of
	// dropping them.
	const MarkersGate = CreateServiceGate<any>({
		GetServices,

		Ready: (Services) => !!(Services?.Markers?.changeOne && Services?.URI),
	});

	const HandleDiagnostics = (Payload: any): void => {
		const Services = GetServices();

		const Markers = (Services as any)?.Markers;

		const URICtor = (Services as any)?.URI;

		if (!Markers?.changeOne || !URICtor) {
			MarkersGate.WhenReady(() => HandleDiagnostics(Payload));

			return;
		}

		const Owner = String(Payload?.owner ?? "");

		const Changed = Array.isArray(Payload?.changedURIs)
			? Payload.changedURIs
			: [];

		for (const Entry of Changed) {
			try {
				const URI = Entry?.uri;

				const RawMarkers: unknown[] = Array.isArray(Entry?.markers)
					? Entry.markers
					: [];

				if (!URI) continue;

				const RealURI =
					typeof URI === "string"
						? URICtor.parse(URI)
						: URI && typeof (URI as any).with === "function"
							? URI
							: URICtor.from(URI);

				// Revive relatedInformation resource URIs so MarkersView
				// label service can render related-info links.
				const FinalMarkers = RawMarkers.map((M: any) => {
					if (
						!M ||
						typeof M !== "object" ||
						!Array.isArray(M.relatedInformation)
					)
						return M;

					return {
						...M,
						relatedInformation: ReviveRelatedInformation(
							M.relatedInformation,

							URICtor,
						),
					};
				});

				Markers.changeOne(Owner, RealURI, FinalMarkers);
			} catch {
				// Swallow - one bad entry must not stop the rest.
			}
		}
	};

	await Register(SkyEvent.DiagnosticsChanged, (Payload: any) => {
		const Owner = String(Payload?.owner ?? Payload?.Owner ?? "");

		if (NativeExtensionHostOwnsDiagnostics && !IsMountainTaskOwner(Owner)) {
			return;
		}

		MarkersGate.WhenReady(() => HandleDiagnostics(Payload));
	});
};
