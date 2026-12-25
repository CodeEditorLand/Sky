/**
 * # Element/Sky/Source/Function/Sky/Bridge/Notification.ts: DOM-rendered notification toast helper with a workbench command attempt first.
 *
 * ## Contract
 *
 * - `Notification(<GetWorkbench>) -> (<Severity>, <Message>, <Actions>?, <OnAction>?) => void`: calls `workbench.action.showMessages` when the workbench exists, then appends a fixed toast to `document.body`.
 * - Action buttons call `OnAction(<Label>)` and remove the toast; after 6 seconds the toast is removed and, if no action was taken, `OnAction(null)` is called.
 * - MUST swallow `OnAction` throws so a button click or timer never throws.
 *
 * ## Limits
 *
 * - The toast is plain DOM with inline styles; severity only picks the left-border color (`error`, `info`, `warning`, default `info`).
 * - The `workbench.action.showMessages` call is best-effort: its result is cast to `{ catch? }` and a rejection or missing handler is ignored.
 * - No toast is deduplicated; each call appends a new element.
 */
/** Build a toast function bound to `<GetWorkbench>`. */
export default (
	GetWorkbench: () => {
		commands: { executeCommand: (id: string) => unknown };
	} | null,
): ((
	Severity: string,

	Message: string,

	Actions?: string[],

	OnAction?: (Label: string | null) => void,
) => void) => {
	return (
		Severity: string,

		Message: string,

		Actions?: string[],

		OnAction?: (Label: string | null) => void,
	): void => {
		const Wb = GetWorkbench();

		if (Wb) {
			// `executeCommand` returns a Thenable; `.catch` exists on real
			// Promises but not every Thenable shape, so reach for it
			// defensively and ignore a missing handler.
			const ShowResult = Wb.commands.executeCommand(
				"workbench.action.showMessages",
			) as { catch?: (handler: () => unknown) => unknown };

			ShowResult.catch?.(() => undefined);
		}

		const Toast = document.createElement("div");

		Toast.style.cssText = `position:fixed;top:16px;right:16px;background:#1e1e1e;color:#ccc;border-left:3px solid ${
			(
				{
					error: "#f44747",

					info: "#007acc",

					warning: "#ddb100",
				} satisfies Record<string, string>
			)[Severity] ?? "#007acc"
		};border-radius:2px;padding:8px 12px;font-size:12px;z-index:10000;max-width:400px;box-shadow:0 2px 8px rgba(0,0,0,0.4);`;

		// Never render an empty toast: callers occasionally send an empty
		// message, and a blank popup looks like a crash to the user.
		Toast.textContent =
			Message.trim() || "FIDDEE needs your attention.";

		// Track whether any action was taken so the auto-dismiss timeout
		// can resolve the round-trip with null if the toast times out.
		let ActionTaken = false;

		if (Actions?.length) {
			const ActionBar = document.createElement("div");

			ActionBar.style.cssText = "display:flex;gap:8px;margin-top:6px;";

			Actions.forEach((Label) => {
				const Btn = document.createElement("button");

				Btn.textContent = Label;

				Btn.style.cssText =
					"background:#007acc;color:#fff;border:none;border-radius:2px;padding:2px 8px;font-size:11px;cursor:pointer;";

				Btn.onclick = () => {
					ActionTaken = true;

					Toast.remove();

					// Resolve the Mountain round-trip with the clicked label.
					try {
						OnAction?.(Label);
					} catch {
						/* never throw from a button click */
					}
				};

				ActionBar.appendChild(Btn);
			});

			Toast.appendChild(ActionBar);
		}

		document.body.appendChild(Toast);

		setTimeout(() => {
			Toast.remove();

			// If the toast auto-dismissed without a button click, resolve
			// with null so Mountain's oneshot doesn't hang for 300 s.
			if (!ActionTaken) {
				try {
					OnAction?.(null);
				} catch {}
			}
		}, 6000);
	};
};
