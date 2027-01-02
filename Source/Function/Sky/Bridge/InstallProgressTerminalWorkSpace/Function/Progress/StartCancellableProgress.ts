/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Progress/StartCancellableProgress.ts: opens a cancellable workbench notification; `false` when `IProgressService` is unavailable.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Progress/StartCancellableProgress
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";
import type CancellableProgressEntry from "../../Type/CancellableProgressEntry.js";
import type ProgressTerminalWorkSpaceRuntime from "../../Type/ProgressTerminalWorkSpaceRuntime.js";
import NotifyProgressCancel from "./NotifyProgressCancel.js";

/** Open a cancellable workbench notification; `false` when `IProgressService` is unavailable. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	ID: string,
	Title?: string,
): boolean => {
	const Svc = ReadCelService(CelServiceKey.Progress);

	if (typeof Svc?.withProgress !== "function") return false;

	try {
		// Reserve the entry so updates and cancellation arriving before the
		// task callback runs still resolve to this progress. The captured
		// identity keeps stale callbacks from touching a reused id.
		const Entry: CancellableProgressEntry = { Resolve: () => {} };

		Runtime.CancellableProgress.set(ID, Entry);

		const Started = Svc.withProgress(
			{
				cancellable: true,
				// 15 = ProgressLocation.Notification.
				location: 15,
				title: Title ?? "Working...",
			},

			(Report: {
				report(Value: {
					message?: string;

					increment?: number;
				}): void;
			}) =>
				new Promise<void>((Resolve) => {
					if (Runtime.CancellableProgress.get(ID) !== Entry) {
						// Completed or cancelled before the task ran.
						Resolve();

						return;
					}

					Entry.Resolve = Resolve;

					Entry.Report = Report;

					const Pending = Entry.Pending;

					Entry.Pending = undefined;

					if (Pending) {
						try {
							Report.report(Pending);
						} catch {
							/* swallow */
						}
					}
				}),

			() => {
				if (Runtime.CancellableProgress.get(ID) !== Entry) return;

				Runtime.CancellableProgress.delete(ID);

				NotifyProgressCancel(ID);

				try {
					Entry.Resolve();
				} catch {
					/* swallow */
				}
			},
		);

		void Promise.resolve(Started).catch(() => {
			if (Runtime.CancellableProgress.get(ID) === Entry) {
				Runtime.CancellableProgress.delete(ID);

				try {
					Entry.Resolve();
				} catch {
					/* swallow */
				}
			}
		});

		return true;
	} catch {
		const Entry = Runtime.CancellableProgress.get(ID);

		if (Entry) {
			Runtime.CancellableProgress.delete(ID);

			try {
				Entry.Resolve();
			} catch {
				/* swallow */
			}
		}

		return false;
	}
};
