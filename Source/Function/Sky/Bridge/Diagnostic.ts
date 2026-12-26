/**
 * # Element/Sky/Source/Function/Sky/Bridge/Diagnostic.ts: fire-and-forget diagnostic line into Mountain's dev-log sink.
 *
 * @module Function/Sky/Bridge/Diagnostic
 *
 * ## Contract
 *
 * - `ToMountain(<Tag>, <Message>, ...<Extras>) -> void`: calls `InvokeMountain("diagnostic:log", [<Tag>, <Message>, ...<Extras>])` without awaiting.
 * - MUST never throw and never await: the invoke rejection is swallowed.
 *
 * ## Limits
 *
 * - A missing Tauri runtime or a failed invoke is silent; nothing is buffered or retried.
 */

import { InvokeMountain } from "../../Polyfill/Tauri.js";

/** Send a diagnostic line to Mountain; never throws, never awaits. */
export default function ToMountain(
	Tag: string,

	Message: string,
	...Extras: unknown[]
): void {

	try {
		void InvokeMountain("diagnostic:log", [Tag, Message, ...Extras]).catch(
			() => {},
		);
	} catch {
		/* swallow */
	}
}
