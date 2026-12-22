/**
 * # Sky/Source/Function/Sky/Bridge/InstallUIRequests.ts: answers Mountain UI request channels and resolves them back over `ResolveUIRequest`.
 *
 * @module Bridge/InstallUIRequests
 *
 * ## Contract
 *
 * - Default export `(Dependencies) -> Promise<void>` registers handlers for `SkyEvent.UIShowMessageRequest`, `SkyEvent.InputBoxShow` and `SkyEvent.QuickPickShow`; the latter two are the live Mountain channels (`sky://input-box/show`, `sky://quickpick/show`) and replace the legacy `sky://ui/show-*-request` listeners.
 * - Every request carrying a `RequestIdentifier` MUST be answered with `ResolveUIRequest(RequestIdentifier, Result)`; message requests resolve the clicked action title or `null`, input boxes resolve the entered string or `undefined`, quick picks resolve the selected item(s) or `null`.
 * - Show-message requests with actions prefer `__CEL_SERVICES__.Notification.notify` with a 60 s null fallback, then fall back to `window.confirm`/`window.prompt`; requests without actions call `ShowNotification` and resolve `null`.
 * - Input-box requests prefer `__CEL_SERVICES__.QuickInput.createInputBox`, then fall back to `window.prompt`; quick-pick requests prefer `createQuickPick`, then fall back to `Relay("cel:quickpick:show", ...)` with a 30 s timer and a `cel:quickpick:resolve` listener.
 *
 * ## Limits
 *
 * - The legacy passive show-message shape (`{ severity, message, actions }` without `RequestIdentifier`) only calls `ShowNotification` and sends no resolve.
 * - `window.confirm`/`window.prompt` and the DOM quick-pick path are blocking/synchronous browser dialogs; the DOM quick-pick resolves from items marked `picked` if no `cel:quickpick:resolve` arrives.
 * - Service calls are wrapped in `try`/`catch` and fall through to the browser fallback on error.
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { Relay } from "./Relay.js";

/** Installs the UI request handlers on the supplied channels. */
export default async (Dependencies: {
	Register: (
		Channel: string,

		Handler: (Payload: unknown) => void,
	) => Promise<void>;

	ShowNotification: (
		severity: string,

		message: string,

		actions?: string[],

		onAction?: (label: string | null) => void,
	) => void;

	ResolveUIRequest: (
		RequestIdentifier: string,

		Result: unknown,
	) => Promise<void>;
}): Promise<void> => {

	const { Register, ShowNotification, ResolveUIRequest } = Dependencies;

	// Mountain emits this for *every* showMessage call regardless
	// of whether actions are provided. Two shapes land here:
	//   Legacy/passive : { severity, message, actions }
	//   Promise/pending: { RequestIdentifier, Payload: { Severity, Message, Options } }
	// The Promise shape carries a RequestIdentifier; the resolve path mirrors
	// the quick-pick / input-box flow.
	await Register(SkyEvent.UIShowMessageRequest, (RawPayload: unknown) => {
		const Raw = RawPayload as ShowMessageRequest | undefined;

		if (Raw?.RequestIdentifier) {
			const Inner = Raw.Payload ?? {};

			const Severity = Inner?.Severity ?? Inner?.severity ?? "info";

			const Message = Inner?.Message ?? Inner?.message ?? "";

			const Options = Inner?.Options ?? Inner?.options ?? {};

			const RawActions = Options?.Actions ?? Options?.actions;

			const Actions: Array<{ title: string }> = Array.isArray(RawActions)

				? (RawActions as Array<{ title: string }>)

				: [];

			if (Actions.length === 0) {
				ShowNotification(Severity, Message, []);

				void ResolveUIRequest(Raw.RequestIdentifier, null);

				return;
			}

			// Prefer INotificationService for proper VS Code notification
			// toasts with clickable action buttons.
			const NotificationSvc = globalThis.__CEL_SERVICES__?.Notification;

			if (
				NotificationSvc &&
				typeof NotificationSvc.notify === "function"
			) {
				try {
					const SeverityEnum: Record<string, number> = {
						error: 3,
						info: 1,
						warn: 2,
						warning: 2,
					};

					const Level = SeverityEnum[Severity.toLowerCase()] ?? 1;

					const RequestID = Raw.RequestIdentifier;

					let Resolved = false;

					let FallbackTimer: number | undefined;

					const ResolveOnce = (Title: string | null) => {
						if (Resolved) return;

						Resolved = true;

						if (FallbackTimer !== undefined) {
							window.clearTimeout(FallbackTimer);
						}

						void ResolveUIRequest(RequestID, Title);
					};

					NotificationSvc.notify({
						actions: {
							primary: Actions.map((A: { title: string }) => ({
								checked: false,
								class: undefined,
								enabled: true,
								id: `cel-msg-action-${A.title}`,
								label: A.title,
								run: () => ResolveOnce(A.title),
								tooltip: A.title,
							})),
						},
						message: Message,
						severity: Level,
					});

					// Timeout fallback - if the toast is dismissed without
					// clicking a button, resolve null after 60 s so Mountain
					// doesn't hang. Cleared inside ResolveOnce when a button
					// click resolves first.
					FallbackTimer = window.setTimeout(
						() => ResolveOnce(null),

						60_000,
					);

					return;
				} catch {
					// Fall through to prompt fallback
				}
			}

			// Prompt fallback
			let Picked: string | null = null;

			const First = Actions[0]?.title ?? "";

			if (Actions.length === 1) {
				if (
					window.confirm(`${Message}

(${First})`)
				) {
					Picked = First;
				}
			} else {
				const Choice = window.prompt(
					`${Message}

Choose: ${Actions.map((A) => A.title).join(" / ")}`,

					First,
				);

				if (Choice && Actions.some((A) => A.title === Choice)) {
					Picked = Choice;
				}
			}

			void ResolveUIRequest(String(Raw?.RequestIdentifier ?? ""), Picked);

			return;
		}

		// Legacy passive shape - still used by telemetry / toast channels.
		ShowNotification(
			Raw?.severity ?? "info",

			Raw?.message ?? "",

			Raw?.actions,
		);
	});

	await Register(
		SkyEvent.InputBoxShow,

		(Raw: unknown) => {
			const { RequestIdentifier, Payload } = Raw as {
				RequestIdentifier?: string;

				Payload?: Record<string, unknown>;
			};

			if (!RequestIdentifier) return;

			const Options = (Payload ?? {}) as InputBoxOptions;

			// Prefer IQuickInputService.createInputBox() for a native VS Code
			// input box experience. Falls back to window.prompt() when the
			// workbench service isn't available yet.
			const QI = globalThis.__CEL_SERVICES__?.QuickInput;

			if (QI && typeof QI.createInputBox === "function") {
				try {
					const IB = QI.createInputBox();

					IB.placeholder =
						Options?.Prompt ??
						Options?.PlaceHolder ??
						Options?.prompt ??
						Options?.placeHolder ??
						"";

					IB.prompt =
						Options?.Prompt ?? Options?.prompt ?? IB.placeholder;

					IB.value = Options?.Value ?? Options?.value ?? "";

					IB.password = !!(Options?.Password ?? Options?.password);

					IB.title = Options?.Title ?? Options?.title ?? "";

					IB.step = Options?.Step ?? Options?.step;

					IB.totalSteps = Options?.TotalSteps ?? Options?.totalSteps;

					IB.ignoreFocusOut = !!(
						Options?.IgnoreFocusOut ?? Options?.ignoreFocusOut
					);

					let Resolved = false;

					const Resolve = (Value: string | undefined) => {
						if (Resolved) return;

						Resolved = true;

						IB.dispose();

						void ResolveUIRequest(RequestIdentifier, Value);
					};

					IB.onDidAccept(() => Resolve(IB.value));

					IB.onDidHide(() => Resolve(undefined));

					IB.show();

					return;
				} catch {
					// Fall through to window.prompt()
				}
			}

			// DOM fallback
			const Answer = window.prompt(
				Options?.Prompt ??
					Options?.PlaceHolder ??
					Options?.prompt ??
					Options?.placeHolder ??
					"",

				Options?.Value ?? Options?.value ?? "",
			);

			void ResolveUIRequest(
				RequestIdentifier,

				Answer === null ? undefined : Answer,
			);
		},
	);

	await Register(
		SkyEvent.QuickPickShow,

		(Raw: unknown) => {
			const { RequestIdentifier, Payload } = Raw as {
				RequestIdentifier?: string;

				Payload?: Record<string, unknown>;
			};

			if (!RequestIdentifier) return;

			const Items = (Payload?.["Items"] ??
				Payload?.["items"] ??
				[]) as unknown[];

			const Options = (Payload?.["Options"] ??
				Payload?.["options"] ??
				{}) as QuickPickOptions;

			// Prefer IQuickInputService.createQuickPick() so the native VS Code
			// quick-pick widget renders (keyboard nav, fuzzy-match, theming).
			// Fall back to the existing CustomEvent+DOM path when unavailable.
			const QI = globalThis.__CEL_SERVICES__?.QuickInput;

			if (QI && typeof QI.createQuickPick === "function") {
				try {
					const Picker = QI.createQuickPick();

					Picker.placeholder =
						Options?.PlaceHolder ??
						Options?.placeHolder ??
						Options?.Placeholder ??
						"";

					Picker.title = Options?.Title ?? Options?.title ?? "";

					Picker.step = Options?.Step ?? Options?.step;

					Picker.totalSteps =
						Options?.TotalSteps ?? Options?.totalSteps;

					Picker.matchOnDescription = !!(
						Options?.MatchOnDescription ??
						Options?.matchOnDescription
					);

					Picker.matchOnDetail = !!(
						Options?.MatchOnDetail ?? Options?.matchOnDetail
					);

					Picker.canSelectMany = !!(
						Options?.CanPickMany ?? Options?.canPickMany
					);

					Picker.ignoreFocusOut = !!(
						Options?.IgnoreFocusOut ?? Options?.ignoreFocusOut
					);

					// Normalise items to the shape IQuickInputService expects.
					Picker.items = (Array.isArray(Items) ? Items : []).map(
						(Item: unknown): QuickPickItemLike => ({
							alwaysShow: !!(
								Item as { alwaysShow?: unknown } | undefined
							)?.alwaysShow,
							description: (
								Item as { description?: unknown } | undefined
							)?.description,
							detail: (Item as { detail?: unknown } | undefined)

								?.detail,
							label:
								typeof Item === "string"
									? Item
									: String(
											(
												Item as
													| { label?: unknown }
													| undefined
											)?.label ?? "",
										),
							picked: !!(Item as { picked?: unknown } | undefined)

								?.picked,
						}),
					);

					let Resolved = false;

					const Resolve = (Value: unknown) => {
						if (Resolved) return;

						Resolved = true;

						Picker.dispose();

						void ResolveUIRequest(RequestIdentifier, Value);
					};

					Picker.onDidAccept(() => {
						const Sel = Picker.canSelectMany
							? Picker.selectedItems
							: (Picker.selectedItems[0] ?? null);

						Resolve(Sel);
					});

					Picker.onDidHide(() => Resolve(null));

					Picker.show();

					return;
				} catch {
					// Fall through to CustomEvent path
				}
			}

			// CustomEvent path when IQuickInputService is unavailable.
			Relay("cel:quickpick:show", { Items, Options, RequestIdentifier });

			const FallbackTimer = window.setTimeout(() => {
				const PickedLabels = Array.isArray(Items)

					? Items.filter(
							(Item) =>
								!!(Item as { picked?: unknown } | undefined)
									?.picked,
						).map(
							(Item) =>
								(Item as { label?: unknown } | undefined)
									?.label ?? null,
						)

					: [];

				const Fallback = Options?.canPickMany
					? PickedLabels
					: (PickedLabels[0] ?? null);

				void ResolveUIRequest(RequestIdentifier, Fallback);
			}, 30_000);

			document.addEventListener(
				"cel:quickpick:resolve",

				(Event: Event) => {
					const Detail = (Event as CustomEvent).detail as
						| { RequestIdentifier?: unknown; Result?: unknown }

						| undefined;

					if (Detail?.RequestIdentifier !== RequestIdentifier) return;

					window.clearTimeout(FallbackTimer);

					void ResolveUIRequest(
						RequestIdentifier,

						Detail?.Result ?? null,
					);
				},

				{ once: true },
			);
		},
	);
};
