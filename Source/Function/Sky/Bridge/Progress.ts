/**
 * # Sky/Source/Function/Sky/Bridge/Progress.ts: progress-toast factory backed by `IProgressService` with a DOM fallback.
 *
 * ## Contract
 *
 * - Default export `() -> { Show, Update, Dismiss }`; each call creates its own `ActiveProgress`, `NativeProgress` and `PendingMessages` maps keyed by progress `ID`.
 * - `Show(ID, Title?, Cancellable?) -> void`: no-op when `ID` is already active; otherwise calls `__CEL_SERVICES__.Progress.withProgress({ location: 15, title: Title ?? "Working...", cancellable: Cancellable === true }, ...)`, and paints a fixed-position DOM toast (`cel-progress-<ID>`) when the service or `withProgress` is missing.
 * - A cancellable progress forwards its cancel gesture to the extension host as `cocoon:notify` `progress.cancel` with `{ handle: ID }`: the native `withProgress` third `onDidCancel` callback sends it and then settles the entry, and the DOM fallback's cancel button sends it before dismissing the toast.
 * - `Update(ID, Message?, Increment?) -> void`: reports through the native `ReportHandle`, caches the value in `PendingMessages` while the native callback has not yet run, else updates the DOM toast label.
 * - `Dismiss(ID) -> void`: resolves the native `withProgress` promise, drops cached messages and removes the DOM toast.
 * - `MUST` call `Resolve` on `Dismiss` for a native entry: the promise handed to `withProgress` never settles otherwise and the notification stays open.
 *
 * ## Limits
 *
 * - Does not share state between factory calls, and does not persist any progress across a reload.
 * - Does not report `Increment` through the DOM fallback; only the label text changes.
 * - Does not re-check `__CEL_SERVICES__` for an existing DOM toast: a service bound after `Show` is never adopted.
 * - Fixes `location` at `15` (Notification); the declared `1` and `10` values are unused.
 * - Does not remove the injected `cel-spin-style` element on `Dismiss`.
 * - The cancel notification is best-effort: without a host invoke port (or with a failing `cocoon:notify`) the progress still closes locally and the extension host keeps waiting for its own cancellation.
 *
 * Because: the factory shape (rather than module-level statics) keeps the helper tree-shakable and avoids cross-test bleed if a test harness mounts the bridge twice.
 */

import { HostInvoke } from "../../Polyfill/Host.js";

/** VS Code `ProgressLocation` values: 1 = SourceControl, 10 = Window (status bar), 15 = Notification. */
type ProgressLocation = 1 | 10 | 15;

/** One native `withProgress` notification, kept until `Dismiss` settles it. */
interface NativeProgressEntry {
	/** Settles the promise handed to `withProgress`, which closes the notification. */
	Resolve: () => void;

	/** `IProgress` handle passed to the callback, present only after the service invokes it. */
	ReportHandle?: {
		/** Report a progress message and/or increment to the notification. */
		report(value: { message?: string; increment?: number }): void;
	};
}

/** Create one progress helper bound to its own per-`ID` state maps. */
export default (): {
	Show: (ID: string, Title?: string, Cancellable?: boolean) => void;

	Update: (ID: string, Message?: string, Increment?: number) => void;

	Dismiss: (ID: string) => void;
} => {
	const ActiveProgress = new Map<string, HTMLElement>();

	const NativeProgress = new Map<string, NativeProgressEntry>();

	const PendingMessages = new Map<
		string,
		{ message?: string; increment?: number }
	>();

	const ResolveProgressService = (): any => {
		try {
			return (globalThis as any).__CEL_SERVICES__?.Progress ?? null;
		} catch {
			return null;
		}
	};

	const StartNativeProgress = (
		ID: string,

		Title?: string,

		Cancellable?: boolean,
	): boolean => {
		const Svc = ResolveProgressService();

		if (!Svc || typeof Svc.withProgress !== "function") return false;

		// Reserve the entry before withProgress so updates and Dismiss calls that
		// arrive before the task callback runs still reach this progress.
		const Entry: NativeProgressEntry = { Resolve: () => {} };

		NativeProgress.set(ID, Entry);

		try {
			const Started = Svc.withProgress(
				{
					cancellable: Cancellable === true,
					// 15 = ProgressLocation.Notification (toast in the
					// notification area). 10 = Window (statusbar). The
					// VS Code enum lives in
					// `vs/platform/progress/common/progress.ts`.
					location: 15 as ProgressLocation,
					title: Title ?? "Working...",
				},

				(Report: {
					report(value: {
						message?: string;

						increment?: number;
					}): void;
				}) =>
					new Promise<void>((Resolve) => {
						if (NativeProgress.get(ID) !== Entry) {
							// Dismissed before the task callback ran.
							Resolve();

							return;
						}

						Entry.Resolve = Resolve;

						Entry.ReportHandle = Report;

						const Pending = PendingMessages.get(ID);

						if (Pending) {
							PendingMessages.delete(ID);

							try {
								Report.report({
									increment: Pending.increment,
									message: Pending.message,
								});
							} catch {}
						}
					}),

				Cancellable === true
					? () => {
							if (NativeProgress.get(ID) !== Entry) return;

							NotifyProgressCancel(ID);

							Dismiss(ID);
						}
					: undefined,
			);

			void Promise.resolve(Started).catch(() => {
				if (NativeProgress.get(ID) === Entry) {
					NativeProgress.delete(ID);

					PendingMessages.delete(ID);

					try {
						Entry.Resolve();
					} catch {}
				}
			});

			return true;
		} catch {
			if (NativeProgress.get(ID) === Entry) {
				NativeProgress.delete(ID);

				PendingMessages.delete(ID);

				try {
					Entry.Resolve();
				} catch {}
			}

			return false;
		}
	};

	/** Tell the extension host that the user cancelled progress `Handle` (best-effort). */
	const NotifyProgressCancel = (Handle: string): void => {
		try {
			const Tauri = HostInvoke();

			if (typeof Tauri !== "function") return;

			Tauri("MountainIPCInvoke", {
				method: "cocoon:notify",

				params: ["progress.cancel", { handle: Handle }],
			}).catch(() => {});
		} catch {
			/* swallow */
		}
	};

	const DismissDOMToast = (ID: string): void => {
		const El = ActiveProgress.get(ID);

		if (El) {
			El.remove();

			ActiveProgress.delete(ID);
		}
	};

	const Dismiss = (ID: string): void => {
		const Native = NativeProgress.get(ID);

		if (Native) {
			try {
				Native.Resolve();
			} catch {}

			NativeProgress.delete(ID);
		}

		PendingMessages.delete(ID);

		DismissDOMToast(ID);
	};

	const ShowDOMToast = (
		ID: string,

		Title?: string,

		Cancellable?: boolean,
	): void => {
		if (ActiveProgress.has(ID)) return;

		const El = document.createElement("div");

		El.id = `cel-progress-${CSS.escape(ID)}`;

		El.className = "cel-progress-toast";

		El.style.cssText =
			"position:fixed;bottom:28px;right:16px;background:#1e1e1e;color:#ccc;border:1px solid #454545;border-radius:4px;padding:8px 12px;font-size:12px;z-index:9998;max-width:320px;display:flex;align-items:center;gap:8px;";

		const Spinner = document.createElement("span");

		Spinner.style.cssText =
			"width:14px;height:14px;border:2px solid #555;border-top-color:#007acc;border-radius:50%;animation:cel-spin 0.8s linear infinite;flex-shrink:0;";

		El.appendChild(Spinner);

		const Label = document.createElement("span");

		Label.className = "cel-progress-label";

		Label.textContent = Title ?? "Loading...";

		El.appendChild(Label);

		if (Cancellable) {
			const CancelBtn = document.createElement("button");

			CancelBtn.textContent = "✕";

			CancelBtn.style.cssText =
				"background:none;border:none;color:#ccc;cursor:pointer;font-size:10px;margin-left:auto;padding:0 2px;";

			CancelBtn.onclick = () => {
				NotifyProgressCancel(ID);

				Dismiss(ID);
			};

			El.appendChild(CancelBtn);
		}

		if (!document.getElementById("cel-spin-style")) {
			const Style = document.createElement("style");

			Style.id = "cel-spin-style";

			Style.textContent =
				"@keyframes cel-spin{to{transform:rotate(360deg)}}";

			document.head.appendChild(Style);
		}

		document.body.appendChild(El);

		ActiveProgress.set(ID, El);
	};

	const UpdateDOMToast = (ID: string, Message?: string): void => {
		const El = ActiveProgress.get(ID);

		if (El && Message) {
			const Label = El.querySelector(".cel-progress-label");

			if (Label) Label.textContent = Message;
		}
	};

	const Show = (ID: string, Title?: string, Cancellable?: boolean): void => {
		if (NativeProgress.has(ID) || ActiveProgress.has(ID)) return;

		if (StartNativeProgress(ID, Title, Cancellable)) return;

		ShowDOMToast(ID, Title, Cancellable);
	};

	const Update = (ID: string, Message?: string, Increment?: number): void => {
		const Native = NativeProgress.get(ID);

		if (Native?.ReportHandle) {
			try {
				Native.ReportHandle.report({
					increment: Increment,
					message: Message,
				});
			} catch {}

			return;
		}

		if (NativeProgress.has(ID)) {
			// Native progress is starting but the Report handle hasn't been
			// captured yet (in-flight callback). Cache the message so the
			// upcoming activation can replay it.
			PendingMessages.set(ID, { increment: Increment, message: Message });

			return;
		}

		UpdateDOMToast(ID, Message);
	};

	return { Dismiss, Show, Update };
};
