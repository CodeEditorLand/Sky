/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallBootMarks.ts: answers Mountain's `sky://diagnostic/get-boot-marks` request with the webview's `performance.mark` entries.
 *
 * @module Bridge/InstallBootMarks
 *
 * ## Contract
 *
 * - `InstallBootMarks({ Register, Invoke? }) -> Promise<void>`: registers `sky://diagnostic/get-boot-marks`; for a payload with a `requestId`, replies with `Invoke("MountainIPCInvoke", { method: "diagnostic:bootMarksResponse", params: [<RequestID>, <Marks>] })` when the bridge passes its correlated `Invoke`, else `InvokeMountain("diagnostic:bootMarksResponse", [<RequestID>, <Marks>])`.
 * - Refuses to answer a payload without `requestId`: returns without sending (mechanism: `if (!RequestID) return`).
 *
 * ## Limits
 *
 * - Marks are collected once per request from `performance.getEntriesByType("mark")`; a missing `performance` or a throw yields `[]`.
 * - A failed reply is swallowed; the request times out on the Mountain side.
 */

import { InvokeMountain } from "../../Polyfill/Tauri.js";

/** One `performance.mark` entry in wire shape. */
type BootMark = {

	/** Mark name. */
	name: string;

	/** Entry type (`mark`). */
	entryType: string;

	/** Start time in milliseconds. */
	startTime: number;

	/** Duration in milliseconds. */
	duration: number;

	/** Mark detail, or `null`. */
	detail: unknown;
};

/** Collect the webview's `performance.mark` entries, or `[]` when unavailable. */
const CollectMarks = (): BootMark[] => {

	try {
		if (typeof performance === "undefined") return [];

		const Entries = performance.getEntriesByType(
			"mark",
		) as PerformanceMark[];

		return Entries.map((Entry) => ({
			detail: (Entry as unknown as { detail?: unknown }).detail ?? null,
			duration: Entry.duration,
			entryType: Entry.entryType,
			name: Entry.name,
			startTime: Entry.startTime,
		}));
	} catch {
		return [];
	}
};

/** Register the boot-marks request listener. */
export default async ({
	Register,

	Invoke,
}: {
	Register: (
		Channel: string,

		Handler: (Payload: any) => void,
	) => Promise<void>;

	Invoke?: (
		Command: string,

		Args?: Record<string, unknown>,
	) => Promise<unknown>;
}): Promise<void> => {

	await Register("sky://diagnostic/get-boot-marks", (Payload: any) => {
		const RequestID = String(Payload?.requestId ?? "");

		if (!RequestID) return;

		try {
			const Marks = CollectMarks();

			if (Invoke) {
				void Invoke("MountainIPCInvoke", {
					method: "diagnostic:bootMarksResponse",

					params: [RequestID, Marks],
				}).catch(() => {});
			} else {
				void InvokeMountain("diagnostic:bootMarksResponse", [
					RequestID,

					Marks,
				]).catch(() => {});
			}
		} catch {
			/* swallow - the request times out on the Mountain side */
		}
	});
};
