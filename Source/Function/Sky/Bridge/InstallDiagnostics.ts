/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallDiagnostics.ts: translates `sky://diagnostics/changed` payloads into `IMarkerService.changeOne` calls.
 *
 * @module Bridge/InstallDiagnostics
 *
 * ## Contract
 *
 * - `InstallDiagnostics({ Register, GetServices, Invoke }) -> Promise<void>`: registers `sky://diagnostics/changed`.
 * - For each entry in `payload.changedURIs`, calls `Markers.changeOne(<owner>, <URI>, <markers>)`, replacing that URI's marker set under the owner; `<URI>` is parsed from a string, kept when it has `.with`, or built with `URI.from`.
 * - Revives `relatedInformation[].resource` values with `URI.revive` / `URI.parse` / `URI.from` before storing so the Problems panel can render the links.
 * - Refuses to push when `Markers.changeOne` or `URI` is absent: reports `owner`, URI count and `pushable=false` through `ToMountain` and returns (mechanism: the `if (!Markers?.changeOne || !URICtor)` guard).
 *
 * ## Limits
 *
 * - A malformed entry is swallowed; the rest of `changedURIs` still applies.
 * - Nothing here opens the Problems panel or changes its `activeFile` filter: markers are only written through `changeOne`, and the panel refreshes from `onMarkerChanged` / `reInitialize()`.
 * - The `Invoke` dependency is accepted but unused.
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { ToMountain } from "./Diagnostic.js";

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
				const Revived =
					URICtor.revive?.(Raw) ??
					(typeof Raw === "string"
						? URICtor.parse(Raw)
						: URICtor.from(Raw));

				return { ...RI, resource: Revived };
			} catch {
				return RI;
			}
		});
	};

	await Register(SkyEvent.DiagnosticsChanged, (Payload: any) => {
		const Services = GetServices();

		const Markers = (Services as any)?.Markers;

		const URICtor = (Services as any)?.URI;

		const Owner = String(Payload?.owner ?? "");

		const Changed = Array.isArray(Payload?.changedURIs)

			? Payload.changedURIs
			: [];

		if (!Markers?.changeOne || !URICtor) {
			ToMountain(
				"markers-bridge",

				`owner=${Owner} uris=${Changed.length} pushable=false markers=${typeof Markers?.changeOne} uri=${!!URICtor}`,
			);

			return;
		}

		for (const Entry of Changed) {
			try {
				const Uri = Entry?.uri;

				const RawMarkers: unknown[] = Array.isArray(Entry?.markers)

					? Entry.markers
					: [];

				if (!Uri) continue;

				const RealURI =
					typeof Uri === "string"
						? URICtor.parse(Uri)

						: Uri && typeof (Uri as any).with === "function"
							? Uri
							: URICtor.from(Uri);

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
	});
};
