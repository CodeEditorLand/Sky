/**
 * # Element/Sky/Source/Function/Sky/Bridge/Notification.ts: shared notification normalization, workbench dispatch and DOM toast fallback.
 *
 * ## Contract
 *
 * - `Notification(<GetWorkbench>) -> (<Severity>, <Message>, <Actions>?, <OnAction>?) => void`: calls `workbench.action.showMessages` when the workbench exists, then appends a fixed toast to `document.body`. Action buttons call `OnAction(<Label>)` and remove the toast; after 6 seconds the toast is removed and, if no action was taken, `OnAction(null)` is called.
 * - `MUST` swallow `OnAction` throws so a button click or timer never throws.
 * - `MUST` never render blank: a missing/whitespace message shows `<ProductNameLong> needs your attention.` (from the generated ProductIdentity), and a blank action label displays `OK`/`Option N` while `OnAction` still receives the caller's original label.
 * - `ResolveMessageText`, `ResolveMessageDetail`, `ResolveActionLabel`, `SeverityLevelOf`, `SeverityNameOf`, `NormalizeNotificationSource` and `FirstNotificationSource` are the single normalization helpers used by every notification path in the bridge.
 * - `ReadNotificationMessage(<Raw>) -> <NotificationMessage>`: one wire reader for `sky://notification/show` (camelCase/PascalCase, flat or nested `options`) and `sky://ui/show-message-request` (`{ RequestIdentifier, Payload: { Severity, Message, Options, MessageOptions } }` or camelCase). It resolves the non-empty body/detail once, the numeric severity and dialog type name, the workbench source and the offered actions.
 * - `DispatchNotificationShow(<Raw>)`: passive `sky://notification/show` path: under the generated `SkyMessagesAdapter.NativeExtensionHostOwns()` guard the stock renderer / Rest's `vscode:showInfoMessage` listener owns the wire, so Sky only relays the DOM event; otherwise modal prompts go through `Dialog.prompt`, `Notification.notify` receives the numeric severity, normalized source, silent/sticky flags, the `notificationId` as the workbench `INotification.id` (upstream dedup key) and the offered actions as primary buttons (each click re-dispatches `cel:notification:action` with `{ id, action, index }` on `document`, since the passive channel has no reply channel), and the shared DOM toast is the fallback when the notification service is unavailable or throws.
 * - `DispatchMessageRequest(<Raw>, { ResolveUIRequest, ShowNotification })`: round-trip `sky://ui/show-message-request` path: modal prompts (buttons, close affordance, title, `custom`), message-only notifications, action-bearing notifications with a 60 s null fallback and close subscription, then `window.confirm`/`window.prompt` fallback; resolves the UI request exactly once. `DispatchLegacyNotification` keeps the legacy passive shape on the DOM toast only.
 *
 * ## Limits
 *
 * - The toast is plain DOM styled by the bundled `Toast.css` classes; severity only picks the left-border color (`error`, `info`, `warning`, default `info`).
 * - The internal `nullExtensionDescription` sentinel is omitted instead of rendered as a source.
 * - `useCustom` is forwarded only as the modal `custom: true` prompt hint (upstream `mainThreadMessageService` reads it only for modal dialogs); `notificationId` is forwarded as the workbench `INotification.id` so upstream deduplicates/replaces same-id notifications, while upstream's extension-notification telemetry helper is not on `__CEL_SERVICES__`, so the telemetry side of `notificationId` is not emitted.
 * - A passive `sky://notification/show` action click has no reply channel to Mountain/Cocoon; it is observable only through the `cel:notification:action` DOM event (action-bearing round-trip requests use `sky://ui/show-message-request` instead).
 * - The `workbench.action.showMessages` call is best-effort: its result is cast to `{ catch? }` and a rejection or missing handler is ignored.
 * - No toast is deduplicated; each call appends a new element.
 */

import {
	CreateContainer,
	type Container,
	type Kind,
	type NoFacets,
} from "@codeeditorland/common/Target/Function/Container.js";

import { CelServiceKey, ReadCelService } from "./Services.Registry.js";

import "./Toast.css";

import { ProductNameLong } from "@codeeditorland/common/Generated/ProductIdentity/Constants.js";
import {
	ScheduleTimeout,
	SystemClock,
	type Timer,
} from "@codeeditorland/common/Target/Function/Clock.js";
import { RecordEffect } from "@codeeditorland/common/Target/Function/EffectLedger.js";
import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { SkyMessagesAdapter } from "../../../Generated/Bridge/SkyBridgeAdapters/Messages.js";

/** Fallback body when a notification or dialog has neither a message nor a detail. */
export const FALLBACK_MESSAGE = `${ProductNameLong} needs your attention.`;

/** Coerce a wire value into trimmed text (`""` when absent or not textual). */
const TrimmedText = (Value: unknown): string =>
	typeof Value === "string"
		? Value.trim()
		: typeof Value === "number" && Number.isFinite(Value)
			? String(Value)
			: "";

/** True for a non-array object record. */
const IsRecord = (Value: unknown): Value is Record<string, any> =>
	!!Value && typeof Value === "object" && !Array.isArray(Value);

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

/** Static text-to-level table for wire severity strings (`Error=3`, `Warning=2`, `Info=1`). */
const SEVERITY_LEVELS: { [Key: string]: number } = {
	error: 3,

	warn: 2,

	warning: 2,
};

/**
 * VS Code `Severity` numeric value (`Ignore=0`, `Info=1`, `Warning=2`,
 * `Error=3`) for a wire severity (number or `info`/`warning`/`error` string).
 * `INotificationService.notify` reads `severity` as a number; a string makes
 * the workbench fall back to `Info` and drops the error/warning styling.
 */
export const SeverityLevelOf = (Value: unknown): number => {
	if (typeof Value === "number" && Number.isFinite(Value)) return Value;

	return SEVERITY_LEVELS[String(Value ?? "").toLowerCase()] ?? 1;
};

/** Static level-to-dialog-type table (`IDialogService.prompt.type`). */
const SEVERITY_NAMES: { [Key: number]: "error" | "warning" | "info" } = {
	2: "warning",

	3: "error",
};

/**
 * Dialog prompt type for a wire severity or numeric level: `3` -> `error`,
 * `2` -> `warning`, everything else -> `info`.
 */
export const SeverityNameOf = (Value: unknown): "error" | "warning" | "info" =>
	SEVERITY_NAMES[SeverityLevelOf(Value)] ?? "info";

/** Workbench `INotification.source` shape. */
export type NotificationSource = string | { id: string; label: string };

/**
 * Normalize an ext-host notification source (`{ identifier, label }`) or a
 * workbench source (`string` / `{ id, label }`) into the `INotification.source`
 * shape the workbench renders. Returns `undefined` for malformed/empty input.
 */
export const NormalizeNotificationSource = (
	Value: unknown,
): NotificationSource | undefined => {
	if (typeof Value === "string") {
		return Value.trim() || undefined;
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
): NotificationSource | undefined => {
	for (const Value of Values) {
		const Source = NormalizeNotificationSource(Value);

		if (Source !== undefined) return Source;
	}

	return undefined;
};

/** Typed body of one offered message action Container row after wire normalization. */
export interface NotificationActionBody {
	/** Original action title (blank titles stay blank for resolve parity). */
	title: string;

	/** True for the dialog's close/cancel affordance. */
	isCloseAffordance?: boolean;
}

export interface NotificationActionKind extends Kind {
	readonly Body: NotificationActionBody;

	readonly Name: "NotificationAction";

	readonly Facets: NoFacets;
}

/** One offered message action after wire normalization. */
export type NotificationAction = Container<NotificationActionKind>;

const CreateNotificationAction = (
	Body: NotificationActionBody,
): NotificationAction =>
	CreateContainer<NotificationActionKind>(
		`NotificationAction:${Body.title}:${Body.isCloseAffordance === true ? "Close" : "Action"}`,

		Body,
	);

/** Typed body of one normalized notification request Container row. */
export interface NotificationMessageBody {
	/** Non-empty body: trimmed message, else trimmed detail, else `FALLBACK_MESSAGE`. */
	Message: string;

	/** Secondary detail only when a non-empty message exists. */
	Detail?: string;

	/** VS Code numeric severity. */
	Severity: number;

	/** Dialog prompt type derived from `Severity`. */
	SeverityName: "error" | "warning" | "info";

	/** Normalized workbench notification source. */
	Source?: NotificationSource;

	/** True when the payload asks for a modal dialog. */
	Modal: boolean;

	/** Trimmed modal title, when present. */
	Title?: string;

	/** True when the modal prompt asks for `custom: true`. */
	UseCustom: boolean;

	/** Passive notification flag. */
	Silent: boolean;

	/** Passive notification flag. */
	Sticky: boolean;

	/** Offered actions in wire order. */
	Actions: NotificationAction[];

	/** `notificationId` hint read for forward-compatibility (telemetry-only upstream). */
	NotificationID?: string;
}

export interface NotificationMessageKind extends Kind {
	readonly Body: NotificationMessageBody;

	readonly Name: "NotificationMessage";

	readonly Facets: NoFacets;
}

/** Normalized notification request Container row shared by passive and round-trip channels. */
export type NotificationMessage = Container<NotificationMessageKind>;

const CreateNotificationMessage = (
	Body: NotificationMessageBody,
): NotificationMessage =>
	CreateContainer<NotificationMessageKind>(
		`NotificationMessage:${Body.NotificationID ?? Body.Message}`,

		Body,
	);

/**
 * Read one notification payload from either wire channel into the normalized
 * `NotificationMessage` shape. Field precedence preserves both producer
 * casings (`severity`/`Severity`, `message`/`Message`, `options`/`Options`).
 */
export const ReadNotificationMessage = (Raw: unknown): NotificationMessage => {
	const Envelope: Record<string, any> = IsRecord(Raw) ? Raw : {};

	const IsRequest =
		!!Envelope["RequestIdentifier"] && IsRecord(Envelope["Payload"]);

	const Inner: Record<string, any> = IsRequest
		? (Envelope["Payload"] as Record<string, any>)
		: Envelope;

	const RawSeverity = IsRequest
		? (Inner["Severity"] ?? Inner["severity"] ?? "info")
		: (Inner["severity"] ?? Inner["Severity"]);

	const RawMessage = IsRequest
		? (Inner["Message"] ?? Inner["message"] ?? "")
		: (Inner["message"] ?? Inner["Message"] ?? Inner["text"] ?? "");

	let Options: any;

	if (IsRequest) {
		const BaseOptions = Inner["Options"] ?? Inner["options"] ?? {};

		const ExtraOptions = Inner["MessageOptions"] ?? Inner["messageOptions"];

		Options =
			IsRecord(ExtraOptions) && IsRecord(BaseOptions)
				? { ...ExtraOptions, ...BaseOptions }
				: BaseOptions;
	} else {
		Options = Inner["options"] ?? Inner["Options"] ?? Inner ?? {};
	}

	const OptionsRecord: Record<string, any> = IsRecord(Options)
		? (Options as Record<string, any>)
		: {};

	const NestedOptions: Record<string, any> | undefined = IsRecord(
		OptionsRecord["options"],
	)
		? (OptionsRecord["options"] as Record<string, any>)
		: undefined;

	const Detail = IsRequest
		? (OptionsRecord["detail"] ??
			OptionsRecord["Detail"] ??
			NestedOptions?.["detail"])
		: (OptionsRecord["detail"] ??
			OptionsRecord["Detail"] ??
			NestedOptions?.["detail"] ??
			Inner["detail"] ??
			Inner["Detail"]);

	const Modal = IsRequest
		? (OptionsRecord["modal"] ??
			OptionsRecord["Modal"] ??
			NestedOptions?.["modal"] ??
			false)
		: (OptionsRecord["modal"] ??
			OptionsRecord["Modal"] ??
			NestedOptions?.["modal"] ??
			Inner["modal"] ??
			Inner["Modal"] ??
			false);

	const Title = IsRequest
		? (OptionsRecord["title"] ??
			OptionsRecord["Title"] ??
			NestedOptions?.["title"])
		: (OptionsRecord["title"] ??
			OptionsRecord["Title"] ??
			NestedOptions?.["title"] ??
			Inner["title"] ??
			Inner["Title"]);

	// Ext-host `MainThreadMessageOptions` hints. `useCustom` is only meaningful
	// for modal dialogs (forwarded as `custom: true`). `notificationId` is the
	// ext-host name for the workbench `INotification.id`: upstream uses it to
	// deduplicate/replace a notification with the same id, and also forwards it
	// to the allowlisted `extensionNotificationTelemetry` helper (not exposed
	// to Sky). It is normalized to a trimmed non-empty string here and sent as
	// `id` by `NotifyWorkbench`.
	const UseCustom =
		OptionsRecord["useCustom"] ??
		OptionsRecord["UseCustom"] ??
		NestedOptions?.["useCustom"] ??
		(IsRequest ? false : (Inner["useCustom"] ?? false));

	const NotificationID =
		TrimmedText(
			OptionsRecord["notificationId"] ??
				OptionsRecord["NotificationID"] ??
				OptionsRecord["NotificationId"] ??
				NestedOptions?.["notificationId"] ??
				NestedOptions?.["notificationID"] ??
				(IsRequest
					? undefined
					: (Inner["notificationId"] ?? Inner["NotificationID"])),
		) || undefined;

	// Ext-host `MainThreadMessageOptions.source` is `{ identifier, label }`;
	// the workbench `INotification.source` accepts a string or `{ id, label }`.
	const Source = IsRequest
		? FirstNotificationSource(
				OptionsRecord["source"],

				OptionsRecord["Source"],

				NestedOptions?.["source"],
			)
		: FirstNotificationSource(
				Inner["source"],

				Inner["Source"],

				OptionsRecord["source"],

				OptionsRecord["Source"],

				NestedOptions?.["source"],

				Inner["extension"],
			);

	const RawActions = IsRequest
		? (Options?.Actions ??
			Options?.actions ??
			(Array.isArray(Options) ? Options : undefined))
		: (Inner["actions"] ??
			Inner["Actions"] ??
			Inner["commands"] ??
			OptionsRecord["actions"] ??
			OptionsRecord["Actions"]);

	const Actions: NotificationAction[] = Array.isArray(RawActions)
		? (RawActions as Array<any>)
				.map((Entry): NotificationAction | undefined =>
					typeof Entry === "string"
						? CreateNotificationAction({ title: Entry })
						: Entry &&
							  typeof Entry === "object" &&
							  typeof Entry.title === "string"
							? CreateNotificationAction({
									title: Entry.title,
									...(typeof Entry.isCloseAffordance ===
									"boolean"
										? {
												isCloseAffordance:
													Entry.isCloseAffordance,
											}
										: {}),
								})
							: undefined,
				)
				.filter(
					(Entry): Entry is NotificationAction => Entry !== undefined,
				)
		: [];

	const TrimmedTitle = TrimmedText(Title);

	return CreateNotificationMessage({
		Actions,

		Detail: ResolveMessageDetail(RawMessage, Detail),

		Message: ResolveMessageText(RawMessage, Detail),

		Modal: Modal === true,

		NotificationID,

		Severity: SeverityLevelOf(RawSeverity),

		SeverityName: SeverityNameOf(RawSeverity),

		Silent: Inner["silent"] === true,

		Source,

		Sticky: Inner["sticky"] === true,

		Title: TrimmedTitle ? TrimmedTitle : undefined,

		UseCustom: UseCustom === true,
	});
};

/** One button offered to a modal prompt. */
export interface DialogButton {
	/** Display label. */
	label: string;

	/** Value returned through the dialog result when pressed. */
	run: () => unknown;
}

/** Options for `PromptNotificationDialog`. */
export interface DialogPromptOptions {
	/** Offered buttons; omitted for a passive modal prompt. */
	Buttons?: DialogButton[];

	/** Cancel button label, or `true` for the workbench default. */
	CancelButton?: unknown;

	/** Called with the selected dialog result when the prompt resolves. */
	OnResult?: (Selected: unknown) => void;

	/** Called when the prompt rejects. */
	OnError?: () => void;
}

/**
 * Render a normalized message through the workbench `IDialogService.prompt`
 * when it is modal and the dialog service is exposed. Returns true when the
 * prompt was accepted (even if its promise later rejects).
 */
export const PromptNotificationDialog = (
	Message: NotificationMessage,

	Options: DialogPromptOptions = {},
): boolean => {
	const Services = ReadCelService();

	const DialogSvc =
		ReadCelService<any>(CelServiceKey.Dialog, Services) ??
		ReadCelService<any>(CelServiceKey.DialogService, Services);

	if (
		Message.Body.Modal !== true ||
		!DialogSvc ||
		typeof DialogSvc.prompt !== "function"
	) {
		return false;
	}

	const Prompt: Record<string, unknown> = {
		message: Message.Body.Message,

		type: Message.Body.SeverityName,
	};

	if (Message.Body.Detail !== undefined) {
		Prompt["detail"] = Message.Body.Detail;
	}

	if (Message.Body.Title !== undefined) {
		Prompt["title"] = Message.Body.Title;
	}

	if (Message.Body.UseCustom === true) {
		Prompt["custom"] = true;
	}

	if (Options.Buttons !== undefined) {
		Prompt["buttons"] = Options.Buttons;
	}

	if (Options.CancelButton !== undefined) {
		Prompt["cancelButton"] = Options.CancelButton;
	}

	try {
		const Result = Promise.resolve(DialogSvc.prompt(Prompt));

		if (Options.OnResult || Options.OnError) {
			Result.then(
				(Value: any) => {
					Options.OnResult?.(
						Value && typeof Value === "object"
							? Value.result
							: Value,
					);
				},

				() => {
					Options.OnError?.();
				},
			);
		} else {
			Result.catch((Failure: unknown) => {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					"notification dialog prompt rejected",

					{
						FailureName:
							Failure instanceof Error
								? Failure.name
								: typeof Failure,

						Source: "Notification.ts:PromptNotificationDialog",
					},
				);
			});
		}

		return true;
	} catch {
		return false;
	}
};

/** One primary action handed to `INotificationService.notify`. */
export interface NotifyAction {
	/** Display label (non-empty). */
	label: string;

	/** Run when the action is pressed. */
	run: () => void;

	/** Tooltip text; defaults to `label`. */
	tooltip?: string;
}

/** Options for `NotifyWorkbench`. */
export interface NotifyOptions {
	/** Primary actions; omitted for a message-only notification. */
	Actions?: NotifyAction[];

	/** Include the passive `silent`/`sticky` flags even when false. */
	PassiveFlags?: boolean;
}

/** Typed body of one notification-service call outcome Container row. */
export interface NotifyResultBody {
	/** True when the notification service accepted the call. */
	Handled: boolean;

	/** Handle returned by `notify` (may be undefined with a fake/partial service). */
	Handle?: any;
}

export interface NotifyResultKind extends Kind {
	readonly Body: NotifyResultBody;

	readonly Name: "NotifyResult";

	readonly Facets: NoFacets;
}

/** Result of calling `INotificationService.notify`. */
export type NotifyResult = Container<NotifyResultKind>;

const CreateNotifyResult = (Body: NotifyResultBody): NotifyResult =>
	CreateContainer<NotifyResultKind>(
		`NotifyResult:${Body.Handled ? "Handled" : "Unhandled"}`,

		Body,
	);

/**
 * Show a notification through the workbench `INotificationService`; never
 * throws. `Handled: false` means the service is unavailable or threw.
 */
export const NotifyWorkbench = (
	Message: NotificationMessage,

	Options: NotifyOptions = {},
): NotifyResult => {
	const NotificationSvc = ReadCelService<any>(CelServiceKey.Notification);

	if (!NotificationSvc || typeof NotificationSvc.notify !== "function") {
		return CreateNotifyResult({ Handled: false });
	}

	const Payload: Record<string, unknown> = {
		message: Message.Body.Message,

		severity: Message.Body.Severity,

		source: Message.Body.Source,
	};

	// `INotification.id`: upstream `NotificationsModel.findNotification`
	// compares ids and closes the older same-id notification, so forwarding the
	// ext-host `notificationId` gives deduplication/replacement parity.
	if (Message.Body.NotificationID !== undefined) {
		Payload["id"] = Message.Body.NotificationID;
	}

	if (Options.Actions && Options.Actions.length > 0) {
		Payload["actions"] = {
			primary: Options.Actions.map((Action, Index) => ({
				checked: false,

				class: undefined,

				enabled: true,

				id: `cel-msg-action-${Index}`,

				label: Action.label,

				run: Action.run,

				tooltip: Action.tooltip ?? Action.label,
			})),
		};
	}

	if (Options.PassiveFlags === true) {
		Payload["silent"] = Message.Body.Silent;

		Payload["sticky"] = Message.Body.Sticky;
	} else {
		if (Message.Body.Silent === true) Payload["silent"] = true;

		if (Message.Body.Sticky === true) Payload["sticky"] = true;
	}

	try {
		const Handle = NotificationSvc.notify(Payload);

		return CreateNotifyResult({ Handle, Handled: true });
	} catch {
		return CreateNotifyResult({ Handled: false });
	}
};

/** Workbench shape needed by the DOM toast fallback. */
export type ToastWorkbench = {
	commands: { executeCommand: (id: string) => unknown };
} | null;

/** Render one DOM toast, attempting `workbench.action.showMessages` first. */
export const ShowToast = (
	GetWorkbench: () => ToastWorkbench,

	Severity: string,

	Message: string,

	Actions?: string[],

	OnAction?: (Label: string | null) => void,

	RequestID?: string,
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

	Toast.className = "cel-toast";

	Toast.classList.add(
		Severity === "error"
			? "cel-toast--error"
			: Severity === "warning"
				? "cel-toast--warning"
				: "cel-toast--info",
	);

	// Never render an empty toast: callers occasionally send an empty
	// message, and a blank popup looks like a crash to the user.
	Toast.textContent = ResolveMessageText(Message);

	if (RequestID) Toast.setAttribute("data-request-id", RequestID);

	// Track whether any action was taken so the auto-dismiss timeout
	// can resolve the round-trip with null if the toast times out.
	let ActionTaken = false;

	if (Actions?.length) {
		const ActionBar = document.createElement("div");

		ActionBar.className = "cel-toast-actions";

		Actions.forEach((Label, Index) => {
			const Btn = document.createElement("button");

			// Display a generic label for a blank action title, but keep
			// the caller's original label for OnAction so the message
			// request resolves against the offered action list.
			Btn.textContent = ResolveActionLabel(Label, Index);

			Btn.className = "cel-toast-action";

			Btn.onclick = () => {
				ActionTaken = true;

				Toast.remove();

				// Resolve the Mountain round-trip with the clicked label.
				try {
					OnAction?.(Label);
				} catch (Failure) {
					/* never throw from a button click; record the failure instead */
					RecordDiagnostic(
						DiagnosticEvent.BridgeHandlerFailed,

						Failure instanceof Error
							? Failure.message
							: String(Failure),

						{
							FailureName:
								Failure instanceof Error
									? Failure.name
									: typeof Failure,

							Source: "Notification.ts:OnAction",
						},
					);
				}
			};

			ActionBar.appendChild(Btn);
		});

		Toast.appendChild(ActionBar);
	}

	document.body.appendChild(Toast);

	ScheduleTimeout(
		SystemClock,

		() => {
			Toast.remove();

			// If the toast auto-dismissed without a button click, resolve
			// with null so Mountain's oneshot doesn't hang for 300 s.
			if (!ActionTaken) {
				try {
					OnAction?.(null);
				} catch (Failure) {
					RecordDiagnostic(
						DiagnosticEvent.BridgeHandlerFailed,

						Failure instanceof Error
							? Failure.message
							: String(Failure),

						{
							FailureName:
								Failure instanceof Error
									? Failure.name
									: typeof Failure,

							Source: "Notification.ts:OnActionAutoDismiss",
						},
					);
				}
			}
		},

		6000,
	);
};

/** Read the workbench global for the passive toast fallback. */
const DefaultToastWorkbench = (): ToastWorkbench => {
	try {
		return typeof window === "undefined"
			? null
			: ((window as any).__CEL_WORKBENCH__ ?? null);
	} catch {
		return null;
	}
};

/** DOM toast fallback for a normalized message when the workbench service is unavailable. */
export const ShowFallbackToast = (
	Message: NotificationMessage,

	Actions?: string[],

	OnAction?: (Label: string | null) => void,
): void => {
	try {
		if (
			typeof document === "undefined" ||
			typeof document.createElement !== "function" ||
			!document.body
		) {
			return;
		}

		ShowToast(
			DefaultToastWorkbench,

			Message.Body.SeverityName,

			Message.Body.Message,

			Actions,

			OnAction,

			Message.Body.NotificationID,
		);
	} catch (Failure) {
		/* toast fallback is best-effort; record the failure without throwing */
		RecordDiagnostic(
			DiagnosticEvent.BridgeHandlerFailed,

			Failure instanceof Error ? Failure.message : String(Failure),

			{
				FailureName:
					Failure instanceof Error ? Failure.name : typeof Failure,

				Source: "Notification.ts:ShowPassiveToast",
			},
		);
	}
};

/**
 * Drive the workbench surface for a passive `sky://notification/show`
 * payload: modal prompt first, then the workbench notification service, then
 * the shared DOM toast fallback.
 */
export const DispatchNotificationShow = (Raw: unknown): void => {
	const Message = ReadNotificationMessage(Raw);

	// Runtime effect ledger: one Toast or Dialog effect per notification
	// request, correlated by the round-trip request identifier, the ext-host
	// notification id, or the message text when neither is present. Recorded
	// before the ownership guard because the stock renderer showing the same
	// message is still this request's one user-visible effect.
	const RequestID = String(
		(Raw as any)?.RequestIdentifier ??
			Message.Body.NotificationID ??
			Message.Body.Message,
	);

	RecordEffect(Message.Body.Modal === true ? "Dialog" : "Toast", {
		id: Message.Body.NotificationID ?? RequestID,

		message: Message.Body.Message,

		requestId: RequestID,

		title: Message.Body.Title,
	});

	// Stock renderer `MainThreadMessageService` owns ext-host messages from the
	// raw reply relay, and Rest's `vscode:showInfoMessage` listener owns the
	// passive `sky://notification/show` wire in native-RPC mode. Suppress the
	// second workbench notification/toast for that mode only; non-native shells
	// keep the Sky-owned notification path.
	if (SkyMessagesAdapter.NativeExtensionHostOwns()) return;

	if (PromptNotificationDialog(Message)) return;

	// Passive notifications have no reply channel; an offered action still
	// renders as a workbench primary button and its click is observable through
	// the `cel:notification:action` DOM event (round-trip requests use
	// `sky://ui/show-message-request` and resolve through `ResolveUIRequest`).
	const Actions: NotifyAction[] | undefined =
		Message.Body.Actions.length > 0
			? Message.Body.Actions.map((Action, Index) => {
					const Label = ResolveActionLabel(
						Action.Body.title,

						Index,

						"OK",
					);

					return {
						label: Label,

						run: () =>
							EmitNotificationAction(
								Message.Body.NotificationID,

								Action.Body.isCloseAffordance === true
									? null
									: Action.Body.title,

								Index,
							),

						tooltip: Label,
					};
				})
			: undefined;

	if (
		!NotifyWorkbench(Message, {
			Actions,

			PassiveFlags: true,
		}).Body.Handled
	) {
		ShowFallbackToast(
			Message,

			Actions
				? Message.Body.Actions.map((Action) => Action.Body.title)
				: undefined,
		);
	}
};

/** Dispatch the observable DOM event for a passive notification action click. */
const EmitNotificationAction = (
	NotificationID: string | undefined,

	Action: string | null,

	Index: number,
): void => {
	try {
		if (
			typeof document === "undefined" ||
			typeof CustomEvent === "undefined" ||
			typeof document.dispatchEvent !== "function"
		) {
			return;
		}

		document.dispatchEvent(
			new CustomEvent("cel:notification:action", {
				detail: { action: Action, id: NotificationID, index: Index },
			}),
		);
	} catch (Failure) {
		/* the DOM event is best-effort; the button click never throws */
		RecordDiagnostic(
			DiagnosticEvent.BridgeHandlerFailed,

			Failure instanceof Error ? Failure.message : String(Failure),

			{
				FailureName:
					Failure instanceof Error ? Failure.name : typeof Failure,

				Source: "Notification.ts:EmitNotificationAction",
			},
		);
	}
};

/** Resolve one pending Mountain UI request by identifier. */
export type ResolveUIRequest = (RequestID: string, Result: unknown) => unknown;

/** Bound DOM toast fallback injected by the bridge. */
export type ShowNotification = (
	Severity: string,

	Message: string,

	Actions?: string[],

	OnAction?: (Label: string | null) => void,
) => void;

/**
 * Drive one round-trip `sky://ui/show-message-request` payload: modal prompt,
 * message-only notification, action-bearing notification, then the confirm /
 * prompt fallback. Always resolves the UI request exactly once.
 */
export const DispatchMessageRequest = (
	Raw: any,

	Dependencies: {
		ResolveUIRequest: ResolveUIRequest;

		ShowNotification: ShowNotification;
	},
): void => {
	const { ResolveUIRequest, ShowNotification } = Dependencies;

	const Message = ReadNotificationMessage(Raw);

	// Runtime effect ledger: one Toast or Dialog effect per round-trip
	// show-message request, correlated by `RequestIdentifier`. The passive
	// `sky://notification/show` path records in `DispatchNotificationShow`;
	// both paths firing for the same request produce a duplicate count.
	const RequestID = String(
		Raw?.RequestIdentifier ??
			Message.Body.NotificationID ??
			Message.Body.Message,
	);

	RecordEffect(Message.Body.Modal === true ? "Dialog" : "Toast", {
		id: Message.Body.NotificationID ?? RequestID,

		message: Message.Body.Message,

		requestId: RequestID,

		title: Message.Body.Title,
	});

	const Actions = Message.Body.Actions;

	if (Message.Body.Modal === true) {
		const Close = Actions.find(
			(Action) => Action.Body.isCloseAffordance === true,
		);

		const Buttons: DialogButton[] = Actions.filter(
			(Action) => Action.Body.isCloseAffordance !== true,
		).map((Action, Index) => ({
			label: ResolveActionLabel(Action.Body.title, Index, "OK"),

			run: () => Action.Body.title,
		}));

		if (
			PromptNotificationDialog(Message, {
				Buttons,

				CancelButton: Close
					? {
							label: ResolveActionLabel(Close.title, 0, "Cancel"),

							run: () => null,
						}
					: Buttons.length > 0
						? true
						: undefined,

				OnError: () => {
					void ResolveUIRequest(String(Raw.RequestIdentifier), null);
				},

				OnResult: (Selected) => {
					void ResolveUIRequest(
						String(Raw.RequestIdentifier),

						typeof Selected === "string" ? Selected : null,
					);
				},
			})
		)
			return;
	}

	if (Actions.length === 0) {
		// Message-only requests are the common case for language-server
		// errors (`showErrorMessage(message)`). Drive the workbench
		// notification service so they reach the Notifications Center
		// with the owning extension's source and severity; the legacy
		// DOM toast is only a fallback when the service is unavailable.
		const Result = NotifyWorkbench(Message);

		if (!Result.Body.Handled) {
			ShowNotification(
				Message.Body.SeverityName,

				Message.Body.Message,

				[],
			);
		}

		void ResolveUIRequest(Raw.RequestIdentifier, null);

		return;
	}

	// Prefer INotificationService for proper VS Code notification toasts with
	// clickable action buttons. `INotificationService.notify` has no
	// `useCustom`/`notificationId` fields: upstream uses `useCustom` only for
	// modal dialogs and `notificationId` only as allowlisted extension
	// telemetry metadata (helper not exposed to Sky), so those hints cannot be
	// passed here.
	let Resolved = false;

	let FallbackTimer: Timer | undefined;

	// Disposable returned by `INotificationHandle.onDidClose`. Upstream dev
	// builds track disposables with `GCBasedDisposableTracker`; dropping this
	// subscription reports `[LEAKED DISPOSABLE]` once the notification is
	// collected. Release it as soon as the request settles.
	let CloseSubscription: { dispose?: () => void } | undefined;

	const ResolveOnce = (Title: string | null) => {
		if (Resolved) return;

		Resolved = true;

		FallbackTimer?.Cancel();

		FallbackTimer = undefined;

		CloseSubscription?.dispose?.();

		CloseSubscription = undefined;

		void ResolveUIRequest(Raw.RequestIdentifier, Title);
	};

	const Result = NotifyWorkbench(Message, {
		Actions: Actions.map((Action, Index) => {
			const Label = ResolveActionLabel(Action.Body.title, Index, "OK");

			return {
				label: Label,

				run: () =>
					ResolveOnce(
						Action.Body.isCloseAffordance === true
							? null
							: Action.Body.title,
					),

				tooltip: Label,
			};
		}),
	});

	if (Result.Body.Handled) {
		const NotificationHandle = Result.Body.Handle as
			| {
					onDidClose?: (
						Listener: () => void,
					) => { dispose?: () => void } | undefined;
			  }
			| undefined;

		// Timeout fallback - if the toast is dismissed without clicking a
		// button, resolve null after 60 s so Mountain doesn't hang. Cleared
		// inside ResolveOnce when a button click resolves first.
		FallbackTimer = ScheduleTimeout(
			SystemClock,

			() => ResolveOnce(null),

			60_000,
		);

		// Closing the toast without clicking an action is a dismiss: resolve
		// null immediately instead of waiting for the fallback timer.
		try {
			const Subscription = NotificationHandle?.onDidClose?.(() =>
				ResolveOnce(null),
			);

			if (Subscription && typeof Subscription.dispose === "function") {
				CloseSubscription = Subscription;

				// A handle that was already closed may fire the listener
				// synchronously during subscription.
				if (Resolved) {
					CloseSubscription.dispose?.();

					CloseSubscription = undefined;
				}
			}
		} catch {
			/* swallow-policy: justified expected handle without onDidClose; the fallback still resolves */
		}

		return;
	}

	// Prompt fallback
	let Picked: string | null = null;

	const FirstAction = Actions[0];

	const FirstTitle = FirstAction?.title ?? "";

	const FirstLabel = ResolveActionLabel(FirstTitle, 0, "OK");

	if (Actions.length === 1) {
		if (
			window.confirm(`${Message.Body.Message}

(${FirstLabel})`)
		) {
			Picked =
				FirstAction?.isCloseAffordance === true ? null : FirstTitle;
		}
	} else {
		const Choices = Actions.map((Action, Index) => ({
			Action,

			Display: ResolveActionLabel(Action.Body.title, Index, "OK"),
		}));

		const Choice = window.prompt(
			`${Message.Body.Message}

Choose: ${Choices.map((Each) => Each.Display).join(" / ")}`,

			FirstLabel,
		);

		const Chosen = Choice
			? Choices.find(
					(Each) =>
						Each.Display === Choice ||
						Each.Action.Body.title === Choice,
				)
			: undefined;

		if (Chosen) {
			Picked =
				Chosen.Action.Body.isCloseAffordance === true
					? null
					: Chosen.Action.Body.title;
		}
	}

	void ResolveUIRequest(String(Raw?.RequestIdentifier ?? ""), Picked);
};

/** Render the legacy passive `{ severity, message, actions }` shape through the DOM toast only. */
export const DispatchLegacyNotification = (
	Raw: any,

	ShowNotification: ShowNotification,
): void => {
	const LegacyMessage = ResolveMessageText(
		Raw?.message ?? Raw?.Message,

		Raw?.detail ?? Raw?.Detail,
	);

	ShowNotification(Raw?.severity ?? "info", LegacyMessage, Raw?.actions);
};

/** Build a toast function bound to `<GetWorkbench>`. */
export default (
	GetWorkbench: () => ToastWorkbench,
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
	): void => ShowToast(GetWorkbench, Severity, Message, Actions, OnAction);
};
