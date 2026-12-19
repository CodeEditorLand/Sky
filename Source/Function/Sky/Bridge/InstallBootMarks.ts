/**
 * @module Bridge/InstallBootMarks
 * @description
 * Answers Mountain's `sky://diagnostic/get-boot-marks` request with the
 * webview's `performance.mark` entries (boot-phase timings such as `land:*`,
 * TTFB and DOMContentLoaded). The answer travels back as the
 * `diagnostic:bootMarksResponse` wire command (`MountainIPCInvoke`), resolving
 * the oneshot Mountain parked for `diagnostic:getBootMarks`.
 */

import { InvokeMountain } from "../../Polyfill/Tauri.js";

type BootMark = {
	name: string;

	entryType: string;

	startTime: number;

	duration: number;

	detail: unknown;
};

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

export default async ({
	Register,
}: {
	Register: (
		Channel: string,

		Handler: (Payload: any) => void,
	) => Promise<void>;
}): Promise<void> => {
	await Register("sky://diagnostic/get-boot-marks", (Payload: any) => {
		const RequestId = String(Payload?.requestId ?? "");

		if (!RequestId) return;

		try {
			void InvokeMountain("diagnostic:bootMarksResponse", [
				RequestId,

				CollectMarks(),
			]).catch(() => {});
		} catch {
			/* swallow - the request times out on the Mountain side */
		}
	});
};
