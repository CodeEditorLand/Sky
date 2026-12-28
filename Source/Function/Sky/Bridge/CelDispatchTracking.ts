/**
 * # Element/Sky/Source/Function/Sky/Bridge/CelDispatchTracking.ts: best-effort tracker for which `cel:*` CustomEvents have at least one consumer.
 *
 * ## Contract
 *
 * - `CelDispatchTracking(<Invoke>) -> { HasConsumer, Log }`: patches `document.addEventListener` once (guarded by `globalThis.__Track`) to record every `cel:`-prefixed event type, and returns the two readers.
 * - `HasConsumer(<DOMEvent>) -> boolean`: whether a `cel:*` listener was registered for that event type.
 * - `Log(<DOMEvent>, <HasConsumer>)`: when `globalThis.__LAND_TRACE_CEL_DISPATCH__` is set and a DOM exists, calls `Invoke("RenderDevLog", ...)` with `consumer-present=<true|false|?>`, where `?` means tracking is inactive; an `Invoke` rejection or throw is recorded through `RecordDiagnostic` as `sky.bridge.diagnostic-delivery-failed`.
 * - Refuses to track without a DOM: the patch is skipped and `Log` returns early (mechanism: `typeof document` check).
 *
 * ## Limits
 *
 * - Only `document.addEventListener` is observed; listeners added elsewhere are not counted.
 * - If defining `addEventListener` throws (WebKit/Safari can make it non-writable), tracking stays inactive and `Log` reports `?` instead of failing.
 * - `Log` is silent unless `__LAND_TRACE_CEL_DISPATCH__` is truthy.
 */
import RecordDiagnostic, {
	DiagnosticEvent,
} from "../../../../../Common/TypeScript/Function/RecordDiagnostic.js";

/** The invoke shape this tracker uses to report a dispatch line. */
type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

/** Install the `cel:*` listener tracker and return its readers. */
export default (
	Invoke: Invoke,
): {
	HasConsumer: (DOMEvent: string) => boolean;

	Log: (DOMEvent: string, HasConsumer: boolean) => void;
} => {
	const Consumers = new Set<string>();

	const HasDOM =
		typeof globalThis !== "undefined" &&
		typeof (globalThis as any).document !== "undefined";

	let TrackingActive = false;

	if (HasDOM && !(globalThis as any).__Track) {
		try {
			const TargetDocument = (globalThis as any).document as Document;

			const OriginalAdd =
				TargetDocument.addEventListener.bind(TargetDocument);

			Object.defineProperty(TargetDocument, "addEventListener", {
				configurable: true,
				value: function PatchedAdd(
					Type: string,

					Listener: EventListenerOrEventListenerObject | null,

					Options?: boolean | AddEventListenerOptions,
				) {
					if (typeof Type === "string" && Type.startsWith("cel:")) {
						Consumers.add(Type);
					}

					return OriginalAdd(
						Type,

						Listener as EventListener,

						Options,
					);
				},
				writable: true,
			});

			(globalThis as any).__Track = true;

			TrackingActive = true;
		} catch {
			TrackingActive = false;
		}
	}

	return {
		HasConsumer: (DOMEvent) => Consumers.has(DOMEvent),

		Log: (DOMEvent, Has) => {
			if (!HasDOM) return;

			if (!(globalThis as any).__LAND_TRACE_CEL_DISPATCH__) return;

			const Flag = TrackingActive ? String(Has) : "?";

			try {
				Invoke("RenderDevLog", {
					Message: `[CelDispatch] event=${DOMEvent} consumer-present=${Flag}`,
					Tag: "cel-dispatch",
					message: `[CelDispatch] event=${DOMEvent} consumer-present=${Flag}`,
					tag: "cel-dispatch",
				}).catch((Failure: unknown) => {
					RecordDiagnostic(
						DiagnosticEvent.BridgeDiagnosticDeliveryFailed,

						"[CelDispatch] RenderDevLog delivery failed",

						{
							Error:
								Failure instanceof Error
									? Failure.message
									: String(Failure),
							Tag: "cel-dispatch",
						},
					);
				});
			} catch (Failure) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeDiagnosticDeliveryFailed,

					`[CelDispatch] RenderDevLog failed: ${String(Failure)}`,

					{
						Error:
							Failure instanceof Error
								? Failure.message
								: String(Failure),
						Tag: "cel-dispatch",
					},
				);
			}
		},
	};
};
