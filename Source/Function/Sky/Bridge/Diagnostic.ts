/**
 * # Element/Sky/Source/Function/Sky/Bridge/Diagnostic.ts: fire-and-forget diagnostic line into Mountain's dev-log sink.
 *
 * @module Function/Sky/Bridge/Diagnostic
 *
 * ## Contract
 *
 * - `ToMountain(<Tag>, <Message>, ...<Extras>) -> void`: calls `InvokeMountain("diagnostic:log", [<Tag>, <Message>, ...<Extras>])` without awaiting.
 * - MUST never throw and never await: a rejected or throwing invoke is recorded as a bounded structured `sky.bridge.diagnostic-delivery-failed` event through the shared Common `RecordDiagnostic` primitive instead of disappearing.
 *
 * ## Limits
 *
 * - A missing Tauri runtime or a failed invoke is still not retried; only the failure is recorded locally.
 * - No ambient session/run/request correlation is attached here; callers that have IDs pass them through the shared recorder explicitly.
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { InvokeMountain } from "../../Polyfill/Tauri.js";

/** Send a diagnostic line to Mountain; never throws, never awaits. */
export default function ToMountain(
	Tag: string,

	Message: string,
	...Extras: unknown[]
): void {
	try {
		void InvokeMountain("diagnostic:log", [Tag, Message, ...Extras]).catch(
			(Error: unknown) => {
				RecordDiagnostic(
					DiagnosticEvent.BridgeDiagnosticDeliveryFailed,

					"diagnostic line was not delivered to Mountain",

					{
						Error:
							Error instanceof Error
								? Error.message
								: String(Error),

						Tag,
					},
				);
			},
		);
	} catch (Error: unknown) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeDiagnosticDeliveryFailed,

			"diagnostic line threw before delivery to Mountain",

			{
				Error: Error instanceof Error ? Error.message : String(Error),

				Tag,
			},
		);
	}
}
