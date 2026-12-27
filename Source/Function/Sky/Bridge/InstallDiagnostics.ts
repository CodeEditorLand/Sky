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
 * - Queues payloads until `Markers.changeOne` and `URI` exist (woken by `cel:services-ready`/`cel:workbench-ready` and a bounded 50 ms retry) so the `sky:replay-events` diagnostics leg is not dropped when `InstallSkyBridge` runs before the workbench publishes `__CEL_SERVICES__`.
 *
 * ## Limits
 *
 * - A malformed entry is swallowed; the rest of `changedURIs` still applies.
 * - Nothing here opens the Problems panel or changes its `activeFile` filter: markers are only written through `changeOne`, and the panel refreshes from `onMarkerChanged` / `reInitialize()`.
 * - The `Invoke` dependency is accepted but unused.
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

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
	// `sky:replay-events` emits retained diagnostics at that moment. Queue
	// payloads until the marker service exists instead of dropping them.
	const MarkersReady = (): boolean => {
		const Services: any = GetServices();

		return !!(Services?.Markers?.changeOne && Services?.URI);
	};

	const PendingDiagnosticPayloads: Array<() => void> = [];

	const FlushPendingDiagnostics = (): void => {
		if (!MarkersReady()) return;

		const Pending = PendingDiagnosticPayloads.splice(
			0,

			PendingDiagnosticPayloads.length,
		);

		for (const Apply of Pending) {
			try {
				Apply();
			} catch {
				/* one rejected payload must not drop the rest */
			}
		}
	};

	let DiagnosticFlushTimer: any = undefined;

	let DiagnosticFlushAttempts = 0;

	const EnsureDiagnosticFlushTimer = (): void => {
		if (DiagnosticFlushTimer !== undefined) return;

		DiagnosticFlushAttempts = 0;

		DiagnosticFlushTimer = setInterval(() => {
			DiagnosticFlushAttempts += 1;

			FlushPendingDiagnostics();

			if (
				PendingDiagnosticPayloads.length === 0 ||
				DiagnosticFlushAttempts > 400
			) {
				clearInterval(DiagnosticFlushTimer);

				DiagnosticFlushTimer = undefined;
			}
		}, 50);
	};

	if (
		typeof window !== "undefined" &&
		typeof window.addEventListener === "function"
	) {
		window.addEventListener("cel:services-ready", FlushPendingDiagnostics);

		window.addEventListener(
			"cel:workbench-ready",

			FlushPendingDiagnostics,
		);
	}

	const WhenMarkersReady = (Apply: () => void): void => {
		if (MarkersReady()) {
			Apply();

			return;
		}

		PendingDiagnosticPayloads.push(Apply);

		EnsureDiagnosticFlushTimer();
	};

	const HandleDiagnostics = (Payload: any): void => {
		const Services = GetServices();

		const Markers = (Services as any)?.Markers;

		const URICtor = (Services as any)?.URI;

		if (!Markers?.changeOne || !URICtor) {
			WhenMarkersReady(() => HandleDiagnostics(Payload));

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

	await Register(SkyEvent.DiagnosticsChanged, HandleDiagnostics);
};
