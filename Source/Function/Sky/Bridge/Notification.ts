/**
 * # Element/Sky/Source/Function/Sky/Bridge/Notification.ts: DOM-rendered notification toast helper with a workbench command attempt first.
 *
 * ## Contract
 *
 * - `Notification(<GetWorkbench>) -> (<Severity>, <Message>, <Actions>?, <OnAction>?) => void`: calls `workbench.action.showMessages` when the workbench exists, then appends a fixed toast to `document.body`.
 * - Action buttons call `OnAction(<Label>)` and remove the toast; after 6 seconds the toast is removed and, if no action was taken, `OnAction(null)` is called.
 * - MUST swallow `OnAction` throws so a button click or timer never throws.
 * - MUST never render blank: a missing/whitespace message shows `FIDDEE needs your attention.`, and a blank action label displays `OK`/`Option N` while `OnAction` still receives the caller's original label.
 * - `ResolveMessageText`, `ResolveMessageDetail` and `ResolveActionLabel` are the shared pure fallback rules used by the toast and the Sky message-dialog bridge.
 *
 * ## Limits
 *
 * - The toast is plain DOM with inline styles; severity only picks the left-border color (`error`, `info`, `warning`, default `info`).
 * - `SeverityLevelOf`, `NormalizeNotificationSource` and `FirstNotificationSource` are shared by the workbench `Notification.notify` bridges (`InstallUIRequests`, `InstallSimpleRelays`); the internal `nullExtensionDescription` sentinel is omitted instead of rendered as a source.
 * - The `workbench.action.showMessages` call is best-effort: its result is cast to `{ catch? }` and a rejection or missing handler is ignored.
 * - No toast is deduplicated; each call appends a new element.
 */

/** Fallback body when a notification or dialog has neither a message nor a detail. */
export const FALLBACK_MESSAGE = "FIDDEE needs your attention.";

/** Coerce a wire value into trimmed text (`""` when absent or not textual). */
const TrimmedText = (Value: unknown): string =>
	typeof Value === "string"
		? Value.trim()
		: typeof Value === "number" && Number.isFinite(Value)
			? String(Value)
			: "";

/**
 * Resolve the body text for a toast or dialog: the trimmed message when
 * present, else the trimmed detail, else the product fallback sentence.
 */
export const ResolveMessageText = (
	Message: unknown,

	Detail?: unknown,
): string => {
	const RawMessage = TrimmedText(Message);

	if (RawMessage) return RawMessage;

	return TrimmedText(Detail) || FALLBACK_MESSAGE;
};

/**
 * Resolve the secondary detail: only returned when a non-empty message exists,
 * so a detail-only payload is shown once (as the body) and never duplicated.
 */
export const ResolveMessageDetail = (
	Message: unknown,

	Detail: unknown,
): string | undefined => {
	const RawMessage = TrimmedText(Message);

	const RawDetail = TrimmedText(Detail);

	return RawMessage && RawDetail ? RawDetail : undefined;
};

/**
 * Display label for an action button: the trimmed label, else `Option N` for
 * later buttons and `Fallback` (normally `OK`) for the first.
 */
export const ResolveActionLabel = (
	Label: unknown,

	Index = 0,

	Fallback = "OK",
): string => {
	const Text = TrimmedText(Label);

	if (Text) return Text;

	return Index > 0 ? `Option ${Index + 1}` : Fallback;
};

/**
 * VS Code `Severity` numeric value (`Ignore=0`, `Info=1`, `Warning=2`,
 * `Error=3`) for a wire severity (number or `info`/`warning`/`error` string).
 * `INotificationService.notify` reads `severity` as a number; a string makes
 * the workbench fall back to `Info` and drops the error/warning styling.
 */
export const SeverityLevelOf = (Value: unknown): number => {
	if (typeof Value === "number" && Number.isFinite(Value)) return Value;

	const Text = String(Value ?? "").toLowerCase();

	if (Text === "error") return 3;

	if (Text === "warning" || Text === "warn") return 2;

	return 1;
};

/**
 * Normalize an ext-host notification source (`{ identifier, label }`) or a
 * workbench source (`string` / `{ id, label }`) into the `INotification.source`
 * shape the workbench renders. Returns `undefined` for malformed/empty input.
 */
export const NormalizeNotificationSource = (
	Value: unknown,
): string | { id: string; label: string } | undefined => {
	if (typeof Value === "string") {
		const Text = Value.trim();

		return Text || undefined;
	}

	if (!Value || typeof Value !== "object") return undefined;

	const Source = Value as {
		id?: unknown;

		identifier?: { id?: unknown; value?: unknown } | unknown;

		label?: unknown;
	};

	const Label = TrimmedText(Source.label);

	const Identifier =
		typeof Source.identifier === "object" && Source.identifier !== null
			? (Source.identifier as { id?: unknown; value?: unknown })
			: undefined;

	const ID =
		typeof Source.id === "string"
			? Source.id
			: typeof Identifier?.id === "string"
				? Identifier.id
				: typeof Identifier?.value === "string"
					? Identifier.value
					: "";

	// The extension host falls back to this sentinel when it cannot attribute
	// a `require('vscode')` call to an extension. It is not a user-facing
	// source; omit it rather than rendering "Null Extension Description".
	if (
		ID === "nullExtensionDescription" ||
		Label === "Null Extension Description"
	) {
		return undefined;
	}

	if (ID && Label) return { id: ID, label: Label };

	return Label || undefined;
};

/** Normalize the first usable notification source among candidate wire values. */
export const FirstNotificationSource = (
	...Values: unknown[]
): string | { id: string; label: string } | undefined => {
	for (const Value of Values) {
		const Source = NormalizeNotificationSource(Value);

		if (Source !== undefined) return Source;
	}

	return undefined;
};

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
		Toast.textContent = ResolveMessageText(Message);

		// Track whether any action was taken so the auto-dismiss timeout
		// can resolve the round-trip with null if the toast times out.
		let ActionTaken = false;

		if (Actions?.length) {
			const ActionBar = document.createElement("div");

			ActionBar.style.cssText = "display:flex;gap:8px;margin-top:6px;";

			Actions.forEach((Label, Index) => {
				const Btn = document.createElement("button");

				// Display a generic label for a blank action title, but keep
				// the caller's original label for OnAction so the message
				// request resolves against the offered action list.
				Btn.textContent = ResolveActionLabel(Label, Index);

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
