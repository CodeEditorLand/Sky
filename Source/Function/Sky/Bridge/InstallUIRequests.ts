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
 * - Live ext-host quick input is driven by long-polling the `quickInput.poll` reverse route (`cocoon:request`): `show` opens a one-shot quick pick (items arriving later via `setItems`), `input` opens a one-shot input box whose value is validated through `quickInput.validate` and applied to `validationMessage`/`severity`, `createOrUpdate` opens/updates a live quick pick or input box session, and `dispose` tears it down. Selection/hide/value/button/active/selection/item-button events are sent back as `cocoon:notify` `quickInput.*` notifications; one-shot results resolve through `quickInput.resolveShow` / `quickInput.resolveInput`.
 * - The `sky://ui/quick-pick/*` and `sky://ui/input-box/*` session channel aliases (`createOrUpdate`, `setItems`, `setError`, `show`, `dispose`, `input`) are also registered and drive the same session wrapper if Mountain emits them directly.
 *
 * ## Limits
 *
 * - The legacy passive show-message shape (`{ severity, message, actions }` without `RequestIdentifier`) only calls `ShowNotification` and sends no resolve.
 * - `window.confirm`/`window.prompt` and the DOM quick-pick path are blocking/synchronous browser dialogs; the DOM quick-pick resolves from items marked `picked` if no `cel:quickpick:resolve` arrives.
 * - Service calls are wrapped in `try`/`catch` and fall through to the browser fallback on error.
 * - Polling only starts when a Tauri invoke function exists; a failed poll backs off 500 ms and retries. If Cocoon's `Protocol/Relay` never forwards quick-open calls (for example before the ext-host handshake), one-shot `$show`/`$input` calls fall back to the 120 s cancellation timeout in Cocoon.
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { TauriInvoke } from "../../Polyfill/Tauri.js";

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

	// ---- Cocoon reverse helpers ----
	//
	// The ext host's `MainThreadQuickOpenShape` calls are captured by Cocoon's
	// `Protocol/Relay` and queued for this bridge, so live `createQuickPick` /
	// `createInputBox` sessions, one-shot `showQuickPick` with async items and
	// `showInputBox` validation all run against the workbench `IQuickInputService`
	// without depending on Mountain's partial quick-open state machine.

	const CocoonRequest = async (
		Method: string,

		Payload: unknown,
	): Promise<any> => {

		try {
			const Call = TauriInvoke();

			if (!Call) return undefined;

			return await Call("MountainIPCInvoke", {
				method: "cocoon:request",

				params: [Method, Payload],
			});
		} catch {
			return undefined;
		}
	};

	const CocoonNotify = (Method: string, Payload: unknown): void => {

		try {
			const Call = TauriInvoke();

			if (!Call) return;

			void Call("MountainIPCInvoke", {
				method: "cocoon:notify",

				params: [Method, Payload],
			}).catch(() => {});
		} catch {
			/* notify failures are non-fatal */
		}
	};

	const Services = (): any => (globalThis as any).__CEL_SERVICES__;

	const QuickInputService = (): any =>
		Services()?.QuickInput ?? Services()?.QuickInputService;

	/** Revive a serialized URI component into the workbench URI object. */
	const ReviveUri = (Value: any): any => {
		if (!Value) return undefined;

		const URI = Services()?.URI;

		try {
			if (typeof Value === "string") {
				return typeof URI?.parse === "function"
					? URI.parse(Value)
					: Value;
			}

			if (typeof URI?.revive === "function") return URI.revive(Value);

			if (typeof URI?.from === "function") return URI.from(Value);
		} catch {
			/* fall back to the raw value */
		}

		return Value;
	};

	/** Map an ext-host `IconPath` DTO to a codicon class when it is a ThemeIcon. */
	const IconClassOf = (Icon: any): string | undefined => {
		if (!Icon || typeof Icon !== "object") return undefined;

		if (typeof Icon.id === "string" && Icon.id.length > 0) {
			return `codicon codicon-${Icon.id}`;
		}

		return undefined;
	};

	/** Map an ext-host `IconPath` DTO to the workbench `{ dark, light }` shape. */
	const IconPathOf = (Icon: any): any => {
		if (!Icon || typeof Icon !== "object") return undefined;

		if (typeof Icon.id === "string") return undefined;

		if (typeof Icon.scheme === "string" || typeof Icon.path === "string") {
			const Uri = ReviveUri(Icon);

			return Uri ? { dark: Uri, light: Uri } : undefined;
		}

		if (Icon.dark || Icon.light) {
			const Dark = ReviveUri(Icon.dark);

			const Light = ReviveUri(Icon.light);

			if (!Dark && !Light) return undefined;

			return { dark: Dark ?? Light, light: Light ?? Dark };
		}

		return undefined;
	};

	/** Map one ext-host quick-input button DTO. */
	const MapButton = (Button: any): QuickInputButtonLike => {

		const Icon = Button?.iconPathDto ?? Button?.iconPath;

		const Mapped: QuickInputButtonLike = {
			handle:
				typeof Button?.handle === "number"
					? Button.handle
					: undefined,

			iconClass: IconClassOf(Icon),

			iconPath: IconPathOf(Icon),

			location:
				typeof Button?.location === "number"
					? Button.location
					: undefined,

			toggle: Button?.toggle,

			tooltip: String(Button?.tooltip ?? ""),
		};

		if (Button?.alwaysVisible === true) Mapped.alwaysVisible = true;

		if (Button?.secondary === true) Mapped.secondary = true;

		if (typeof Button?.label === "string") Mapped.label = Button.label;

		return Mapped;
	};

	/** Map ext-host quick-pick item DTOs to workbench `IQuickPickItem`s. */
	const MapItems = (RawItems: unknown): QuickPickItemLike[] => {
		const List = Array.isArray(RawItems) ? RawItems : [];

		return List.map((Raw: any): QuickPickItemLike => {
			if (typeof Raw === "string") {
				return { label: Raw, type: "item" };
			}

			if (Raw?.type === "separator") {
				return {
					label: String(Raw?.label ?? ""),

					type: "separator",
				};
			}

			const Icon = Raw?.iconPathDto ?? Raw?.iconPath;

			const Mapped: QuickPickItemLike = {
				alwaysShow: !!Raw?.alwaysShow,

				description: Raw?.description,

				detail: Raw?.detail,

				handle:
					typeof Raw?.handle === "number"
						? Raw.handle
						: undefined,

				iconClass: IconClassOf(Icon),

				iconPath: IconPathOf(Icon),

				label: String(Raw?.label ?? ""),

				picked: !!Raw?.picked,

				resourceUri: Raw?.resourceUri
					? ReviveUri(Raw.resourceUri)
					: undefined,

				tooltip: Raw?.tooltip,

				type: "item",
			};

			if (Array.isArray(Raw?.buttons)) {
				Mapped.buttons = Raw.buttons.map(MapButton);
			}

			return Mapped;
		});
	};

	/** Extract the ext-host item handles of the supplied workbench items. */
	const HandlesOfItems = (Items: unknown): number[] =>
		(Array.isArray(Items) ? Items : [])
			.map((Item: any) => Item?.handle)
			.filter((Handle): Handle is number => typeof Handle === "number");

	/** Resolve handle numbers against the picker's current item list. */
	const ResolveItems = (
		Picker: QuickPickLike,

		Handles: unknown,
	): QuickPickItemLike[] => {

		const ByHandle = new Map<number, QuickPickItemLike>();

		for (const Item of Array.isArray(Picker.items) ? Picker.items : []) {
			if (typeof Item.handle === "number") {
				ByHandle.set(Item.handle, Item);
			}
		}

		return (Array.isArray(Handles) ? Handles : [])
			.map((Handle: any) => ByHandle.get(Number(Handle)))
			.filter((Item): Item is QuickPickItemLike => !!Item);
	};

	/** Apply one ext-host quick-input update object to a picker or input box. */
	const ApplyUpdate = (
		Target: any,

		Params: any,

		Kind: "quickPick" | "inputBox",
	): void => {
		if (!Params || typeof Params !== "object") return;

		const Has = (Key: string) =>
			Object.prototype.hasOwnProperty.call(Params, Key);

		const Set = (Key: string, Value: any): void => {
			try {
				Target[Key] = Value;
			} catch {
				/* the workbench widget may not expose every field */
			}
		};

		if (Kind === "quickPick") {
			if (Has("items")) {
				Target.items = MapItems(Params.items);
			}

			if (Has("activeItems")) {
				Set("activeItems", ResolveItems(Target, Params.activeItems));
			}

			if (Has("selectedItems")) {
				Set(
					"selectedItems",
					ResolveItems(Target, Params.selectedItems),
				);
			}
		}

		if (Has("buttons")) {
			Set(
				"buttons",
				(Array.isArray(Params.buttons) ? Params.buttons : []).map(
					MapButton,
				),
			);
		}

		for (const Key of [
			"title",

			"step",

			"totalSteps",

			"placeholder",

			"prompt",

			"value",

			"valueSelection",

			"password",

			"ignoreFocusOut",

			"enabled",

			"busy",

			"validationMessage",

			"severity",

			"canSelectMany",

			"matchOnDescription",

			"matchOnDetail",

			"matchOnLabel",

			"sortByLabel",

			"keepScrollPosition",

			"quickNavigate",

			"hideInput",

			"contextKey",

			"anchor",

			"anchorPosition",
		]) {
			if (!Has(Key)) continue;

			Set(Key, Params[Key] === null ? undefined : Params[Key]);
		}

		if (Has("visible")) {
			try {
				if (Params.visible) Target.show?.();
				else Target.hide?.();
			} catch {
				/* hide/show failures are non-fatal */
			}
		}
	};

	/** Translate an ext-host validation result into the workbench input-box shape. */
	const ApplyValidation = (Box: InputBoxLike, Result: any): void => {
		if (typeof Result === "string") {
			Box.validationMessage = Result;

			Box.severity = 3;

			return;
		}

		if (Result && typeof Result === "object") {
			Box.validationMessage =
				typeof Result.content === "string"
					? Result.content
					: undefined;

			Box.severity =
				typeof Result.severity === "number"
					? Result.severity
					: Result.content
						? 3
						: 0;

			return;
		}

		Box.validationMessage = undefined;

		Box.severity = 0;
	};

	/** Validate one input-box value through the ext host's `$validateInput`. */
	const ValidateInputBox = async (
		Box: InputBoxLike,

		Value: string,
	): Promise<any> => {

		const Result = await CocoonRequest("quickInput.validate", {
			value: Value,
		});

		try {
			ApplyValidation(Box, Result);
		} catch {
			/* widget may already be disposed */
		}

		return Result;
	};

	/** Whether an ext-host validation result blocks accepting the input box. */
	const IsValidationError = (Result: any): boolean => {
		if (typeof Result === "string") return Result.length > 0;

		if (Result && typeof Result === "object") {
			if (typeof Result.severity === "number") {
				return Result.severity === 3;
			}

			return !!Result.content;
		}

		return false;
	};

	type ShowSession = {
		Instance: number;
		Picker: QuickPickLike;
		Resolved: boolean;
	};

	type InputRequest = {
		Box: InputBoxLike;
		RequestId: number;
		Resolved: boolean;
	};

	type LiveSession = {
		Box?: InputBoxLike;
		Kind: "inputBox" | "quickPick";
		Picker?: QuickPickLike;
	};

	const ShowSessions = new Map<number, ShowSession>();

	const InputRequests = new Map<number, InputRequest>();

	const LiveSessions = new Map<number, LiveSession>();

	const ResolveShow = (Session: ShowSession, Result: unknown): void => {
		if (Session.Resolved) return;

		Session.Resolved = true;

		ShowSessions.delete(Session.Instance);

		try {
			Session.Picker.hide?.();
		} catch {}

		try {
			Session.Picker.dispose();
		} catch {}

		void CocoonRequest("quickInput.resolveShow", {
			instance: Session.Instance,

			result: Result ?? null,
		});
	};

	const ResolveInputRequest = (
		Request: InputRequest,

		Value: unknown,
	): void => {
		if (Request.Resolved) return;

		Request.Resolved = true;

		InputRequests.delete(Request.RequestId);

		try {
			Request.Box.dispose();
		} catch {}

		void CocoonRequest("quickInput.resolveInput", {
			requestId: Request.RequestId,

			value: Value ?? null,
		});
	};

	const WireLiveQuickPick = (Id: number, Picker: QuickPickLike): void => {
		try {
			Picker.onDidAccept?.(() => {
				CocoonNotify("quickInput.onDidAccept", { sessionId: Id });
			});
		} catch {}

		try {
			Picker.onDidHide?.(() => {
				CocoonNotify("quickInput.onDidHide", { sessionId: Id });
			});
		} catch {}

		try {
			Picker.onDidChangeValue?.((Value) => {
				CocoonNotify("quickInput.onDidChangeValue", {
					sessionId: Id,

					value: Value,
				});
			});
		} catch {}

		try {
			Picker.onDidTriggerButton?.((Button: any) => {
				CocoonNotify("quickInput.onDidTriggerButton", {
					checked: Button?.toggle?.checked,

					handle: Button?.handle,

					sessionId: Id,
				});
			});
		} catch {}

		try {
			Picker.onDidChangeActive?.((Items) => {
				CocoonNotify("quickInput.onDidChangeActive", {
					handles: HandlesOfItems(Items),

					sessionId: Id,
				});
			});
		} catch {}

		try {
			Picker.onDidChangeSelection?.((Items) => {
				CocoonNotify("quickInput.onDidChangeSelection", {
					handles: HandlesOfItems(Items),

					sessionId: Id,
				});
			});
		} catch {}

		try {
			Picker.onDidTriggerItemButton?.((Event) => {
				CocoonNotify("quickInput.onDidTriggerItemButton", {
					checked: Event?.button?.toggle?.checked,

					handle: Event?.button?.handle,

					itemHandle: Event?.item?.handle,

					sessionId: Id,
				});
			});
		} catch {}
	};

	const WireLiveInputBox = (Id: number, Box: InputBoxLike): void => {
		try {
			Box.onDidAccept(() => {
				CocoonNotify("quickInput.onDidAccept", { sessionId: Id });
			});
		} catch {}

		try {
			Box.onDidHide(() => {
				CocoonNotify("quickInput.onDidHide", { sessionId: Id });
			});
		} catch {}

		try {
			Box.onDidChangeValue?.((Value) => {
				CocoonNotify("quickInput.onDidChangeValue", {
					sessionId: Id,

					value: Value,
				});
			});
		} catch {}

		try {
			Box.onDidTriggerButton?.((Button: any) => {
				CocoonNotify("quickInput.onDidTriggerButton", {
					checked: Button?.toggle?.checked,

					handle: Button?.handle,

					sessionId: Id,
				});
			});
		} catch {}
	};

	/** Open the one-shot picker for an ext-host `$show` call. */
	const HandleShow = (Instance: number, Options: any): void => {

		const QI = QuickInputService();

		if (!QI || typeof QI.createQuickPick !== "function") {
			void CocoonRequest("quickInput.resolveShow", {
				instance: Instance,

				result: null,
			});

			return;
		}

		try {
			const Picker = QI.createQuickPick() as QuickPickLike;

			Picker.title = String(Options?.title ?? "");

			Picker.placeholder = String(
				Options?.placeHolder ?? Options?.placeholder ?? "",
			);

			Picker.prompt = Options?.prompt;

			Picker.matchOnDescription = !!Options?.matchOnDescription;

			Picker.matchOnDetail = !!Options?.matchOnDetail;

			Picker.canSelectMany = !!Options?.canPickMany;

			Picker.ignoreFocusOut = !!(
				Options?.ignoreFocusLost ?? Options?.ignoreFocusOut
			);

			// Items arrive later through `setItems`; show the picker busy until
			// they do, matching `IQuickInputService.pick`'s loading state.
			Picker.busy = true;

			const Session: ShowSession = {
				Instance,

				Picker,

				Resolved: false,
			};

			ShowSessions.set(Instance, Session);

			Picker.onDidAccept(() => {
				const Selected = Array.isArray(Picker.selectedItems)
					? Picker.selectedItems
					: [];

				const Handles = HandlesOfItems(Selected);

				ResolveShow(
					Session,

					Picker.canSelectMany
						? Handles
						: (Handles[0] ?? null),
				);
			});

			Picker.onDidHide(() => {
				ResolveShow(Session, null);
			});

			Picker.onDidChangeActive?.((Items) => {
				const Handle = HandlesOfItems(Items)[0];

				if (typeof Handle === "number") {
					CocoonNotify("quickInput.onItemSelected", {
						handle: Handle,
					});
				}
			});

			Picker.show();
		} catch {
			void CocoonRequest("quickInput.resolveShow", {
				instance: Instance,

				result: null,
			});
		}
	};

	/** Open the one-shot input box for an ext-host `$input` call. */
	const HandleInput = (
		RequestId: number,

		Options: any,

		Validate: boolean,
	): void => {

		const QI = QuickInputService();

		if (!QI || typeof QI.createInputBox !== "function") {
			void CocoonRequest("quickInput.resolveInput", {
				requestId: RequestId,

				value: null,
			});

			return;
		}

		try {
			const Box = QI.createInputBox() as InputBoxLike;

			Box.title = String(Options?.title ?? "");

			Box.password = !!Options?.password;

			Box.placeholder = String(
				Options?.placeHolder ?? Options?.placeholder ?? "",
			);

			Box.prompt = Options?.prompt;

			Box.value = String(Options?.value ?? "");

			if (Array.isArray(Options?.valueSelection)) {
				Box.valueSelection = Options.valueSelection;
			}

			Box.ignoreFocusOut = !!(
				Options?.ignoreFocusLost ?? Options?.ignoreFocusOut
			);

			const Request: InputRequest = {
				Box,

				RequestId,

				Resolved: false,
			};

			InputRequests.set(RequestId, Request);

			Box.onDidAccept(() => {
				if (!Validate) {
					ResolveInputRequest(Request, Box.value ?? "");

					return;
				}

				void ValidateInputBox(Box, Box.value ?? "").then(
					(Result) => {
						if (!IsValidationError(Result)) {
							ResolveInputRequest(Request, Box.value ?? "");
						}
					},
				);
			});

			Box.onDidHide(() => {
				ResolveInputRequest(Request, undefined);
			});

			const OnDidChangeValue = Box.onDidChangeValue;

			if (Validate && typeof OnDidChangeValue === "function") {
				OnDidChangeValue.call(Box, (Value: string) => {
					void ValidateInputBox(Box, Value);
				});

				void ValidateInputBox(Box, Box.value ?? "");
			}

			Box.show();
		} catch {
			void CocoonRequest("quickInput.resolveInput", {
				requestId: RequestId,

				value: null,
			});
		}
	};

	/** Apply one live `$createOrUpdate` update, creating the session on first use. */
	const HandleCreateOrUpdate = (Params: any): void => {
		if (!Params || typeof Params !== "object") return;

		const Id = Number(Params.id ?? Params.sessionId);

		if (!Number.isFinite(Id)) return;

		let Session = LiveSessions.get(Id);

		if (!Session) {
			const QI = QuickInputService();

			if (!QI) return;

			const Kind: "inputBox" | "quickPick" =
				Params.type === "inputBox" ? "inputBox" : "quickPick";

			if (Kind === "quickPick") {
				if (typeof QI.createQuickPick !== "function") return;

				const Picker = QI.createQuickPick() as QuickPickLike;

				WireLiveQuickPick(Id, Picker);

				Session = { Kind, Picker };
			} else {
				if (typeof QI.createInputBox !== "function") return;

				const Box = QI.createInputBox() as InputBoxLike;

				WireLiveInputBox(Id, Box);

				Session = { Box, Kind };
			}

			LiveSessions.set(Id, Session);
		}

		ApplyUpdate(
			Session.Kind === "quickPick" ? Session.Picker : Session.Box,

			Params,

			Session.Kind,
		);
	};

	/** Dispatch one queued quick-input event from Cocoon. */
	const HandleQuickInputEvent = (Event: any): void => {
		if (!Event || typeof Event !== "object") return;

		switch (Event.kind) {
			case "show":
				HandleShow(Number(Event.instance), Event.options);

				break;

			case "items": {
				const Session = ShowSessions.get(Number(Event.instance));

				if (!Session) {
					const Live = LiveSessions.get(Number(Event.instance));

					if (Live && Live.Kind === "quickPick" && Live.Picker) {
						try {
							Live.Picker.items = MapItems(Event.items);
						} catch {}
					}

					break;
				}

				const Items = MapItems(Event.items);

				try {
					Session.Picker.items = Items;

					Session.Picker.busy = false;

					Session.Picker.selectedItems = Items.filter(
						(Item) => Item.picked === true,
					);
				} catch {
					/* picker may have been disposed */
				}

				break;
			}

			case "error": {
				const Session = ShowSessions.get(Number(Event.instance));

				if (!Session) {
					const Live = LiveSessions.get(Number(Event.instance));

					if (Live) {
						try {
							const Target: any = Live.Picker ?? Live.Box;

							if (Target) {
								Target.validationMessage = String(
									Event.error?.message ??
										Event.error ??
										"",
								);

								Target.severity = 3;
							}
						} catch {}
					}

					break;
				}

				try {
					Session.Picker.busy = false;

					Session.Picker.validationMessage = String(
						Event.error?.message ?? Event.error ?? "",
					);

					Session.Picker.severity = 3;
				} catch {}

				ResolveShow(Session, null);

				break;
			}

			case "input":
				HandleInput(
					Number(Event.requestId),

					Event.options,

					Event.validateInput === true,
				);

				break;

			case "createOrUpdate":
				HandleCreateOrUpdate(Event.params);

				break;

			case "dispose": {
				const SessionId = Number(Event.sessionId);

				const Live = LiveSessions.get(SessionId);

				if (Live) {
					LiveSessions.delete(SessionId);

					try {
						Live.Picker?.dispose();

						Live.Box?.dispose();
					} catch {}
				}

				break;
			}
		}
	};

	// Long-poll Cocoon for queued quick-input events. The loop only starts when
	// Tauri is present; a failed call backs off before retrying so a bridge that
	// is not connected does not spin.
	const StartQuickInputPolling = (): void => {

		let Running = false;

		const Poll = async (): Promise<void> => {
			if (Running) return;

			Running = true;

			for (;;) {
				let Response: any;

				try {
					Response = await CocoonRequest("quickInput.poll", {
						timeoutMs: 15000,
					});
				} catch {
					Response = undefined;
				}

				if (Response && Array.isArray(Response.events)) {
					for (const Event of Response.events) {
						try {
							HandleQuickInputEvent(Event);
						} catch {
							/* one bad event must not kill the poll loop */
						}
					}

					continue;
				}

				await new Promise((Resolve) => setTimeout(Resolve, 500));
			}
		};

		void Poll();
	};

	if (typeof TauriInvoke() === "function") {
		StartQuickInputPolling();
	}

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

			if (!RequestIdentifier) {
				const Session = (Payload ?? Raw) as Record<string, any>;

				if (
					Session &&
					typeof Session === "object" &&
					(Session.id !== undefined ||
						Session.sessionId !== undefined)
				) {
					HandleCreateOrUpdate({
						...Session,

						type: "inputBox",

						visible: Session.visible ?? true,
					});
				}

				return;
			}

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

			if (!RequestIdentifier) {
				const Session = (Payload ?? Raw) as Record<string, any>;

				if (
					Session &&
					typeof Session === "object" &&
					(Session.id !== undefined ||
						Session.sessionId !== undefined)
				) {
					HandleCreateOrUpdate({
						...Session,

						type: "quickPick",

						visible: Session.visible ?? true,
					});
				}

				return;
			}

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

	// ---- Forward-compatible session channels ----
	//
	// The ext-host quick-input path runs through `quickInput.poll`; these
	// listeners accept the same session updates if Mountain starts emitting
	// `sky://ui/quick-pick/*` / `sky://ui/input-box/*` channels directly.
	const SessionParams = (Payload: any): any => {
		if (
			Payload &&
			typeof Payload === "object" &&
			!Array.isArray(Payload) &&
			Payload.Payload &&
			typeof Payload.Payload === "object"
		) {
			return Payload.Payload;
		}

		return Payload;
	};

	const SessionIdFrom = (Payload: any): number => {
		if (Array.isArray(Payload)) return Number(Payload[0]);

		const Inner = SessionParams(Payload);

		return Number(
			Inner?.sessionId ?? Inner?.id ?? Inner?.SessionId ?? Inner?.Id,
		);
	};

	const SessionItemsFrom = (Payload: any): unknown[] => {
		if (Array.isArray(Payload)) {
			return Array.isArray(Payload[1]) ? Payload[1] : [];
		}

		const Inner = SessionParams(Payload);

		return Array.isArray(Inner?.items)
			? Inner.items
			: Array.isArray(Inner?.Items)
				? Inner.Items
				: [];
	};

	const SessionAliases: Array<
		readonly [string, (Payload: any) => void]
	> = [
		[
			"sky://ui/quick-pick/createOrUpdate",

			(Payload) => {
				const Params = SessionParams(Payload);

				if (Params && typeof Params === "object") {
					HandleCreateOrUpdate({
						...Params,

						type: "quickPick",
					});
				}
			},
		],

		[
			"sky://quickpick/createOrUpdate",

			(Payload) => {
				const Params = SessionParams(Payload);

				if (Params && typeof Params === "object") {
					HandleCreateOrUpdate({
						...Params,

						type: "quickPick",
					});
				}
			},
		],

		[
			"sky://ui/quick-pick/setItems",

			(Payload) => {
				HandleQuickInputEvent({
					instance: SessionIdFrom(Payload),

					items: SessionItemsFrom(Payload),

					kind: "items",
				});
			},
		],

		[
			"sky://quickpick/setItems",

			(Payload) => {
				HandleQuickInputEvent({
					instance: SessionIdFrom(Payload),

					items: SessionItemsFrom(Payload),

					kind: "items",
				});
			},
		],

		[
			"sky://ui/quick-pick/setError",

			(Payload) => {
				const Inner = SessionParams(Payload);

				HandleQuickInputEvent({
					error: Inner?.error ?? Inner?.Error ?? Inner,

					instance: SessionIdFrom(Payload),

					kind: "error",
				});
			},
		],

		[
			"sky://quickpick/setError",

			(Payload) => {
				const Inner = SessionParams(Payload);

				HandleQuickInputEvent({
					error: Inner?.error ?? Inner?.Error ?? Inner,

					instance: SessionIdFrom(Payload),

					kind: "error",
				});
			},
		],

		[
			"sky://ui/quick-pick/dispose",

			(Payload) => {
				HandleQuickInputEvent({
					kind: "dispose",

					sessionId: SessionIdFrom(Payload),
				});
			},
		],

		[
			"sky://quickpick/dispose",

			(Payload) => {
				HandleQuickInputEvent({
					kind: "dispose",

					sessionId: SessionIdFrom(Payload),
				});
			},
		],

		[
			"sky://ui/quick-pick/show",

			(Payload) => {
				const Params = SessionParams(Payload);

				if (Params && typeof Params === "object") {
					HandleCreateOrUpdate({
						...Params,

						type: "quickPick",

						visible: true,
					});
				}
			},
		],

		[
			"sky://ui/input-box/createOrUpdate",

			(Payload) => {
				const Params = SessionParams(Payload);

				if (Params && typeof Params === "object") {
					HandleCreateOrUpdate({
						...Params,

						type: "inputBox",
					});
				}
			},
		],

		[
			"sky://input-box/createOrUpdate",

			(Payload) => {
				const Params = SessionParams(Payload);

				if (Params && typeof Params === "object") {
					HandleCreateOrUpdate({
						...Params,

						type: "inputBox",
					});
				}
			},
		],

		[
			"sky://ui/input-box/setItems",

			(Payload) => {
				HandleQuickInputEvent({
					instance: SessionIdFrom(Payload),

					items: SessionItemsFrom(Payload),

					kind: "items",
				});
			},
		],

		[
			"sky://input-box/setItems",

			(Payload) => {
				HandleQuickInputEvent({
					instance: SessionIdFrom(Payload),

					items: SessionItemsFrom(Payload),

					kind: "items",
				});
			},
		],

		[
			"sky://ui/input-box/setError",

			(Payload) => {
				const Inner = SessionParams(Payload);

				HandleQuickInputEvent({
					error: Inner?.error ?? Inner?.Error ?? Inner,

					instance: SessionIdFrom(Payload),

					kind: "error",
				});
			},
		],

		[
			"sky://input-box/setError",

			(Payload) => {
				const Inner = SessionParams(Payload);

				HandleQuickInputEvent({
					error: Inner?.error ?? Inner?.Error ?? Inner,

					instance: SessionIdFrom(Payload),

					kind: "error",
				});
			},
		],

		[
			"sky://ui/input-box/dispose",

			(Payload) => {
				HandleQuickInputEvent({
					kind: "dispose",

					sessionId: SessionIdFrom(Payload),
				});
			},
		],

		[
			"sky://input-box/dispose",

			(Payload) => {
				HandleQuickInputEvent({
					kind: "dispose",

					sessionId: SessionIdFrom(Payload),
				});
			},
		],

		[
			"sky://ui/input-box/show",

			(Payload) => {
				const Params = SessionParams(Payload);

				if (Params && typeof Params === "object") {
					HandleCreateOrUpdate({
						...Params,

						type: "inputBox",

						visible: true,
					});
				}
			},
		],

		[
			"sky://ui/input-box/input",

			(Payload) => {
				const Params = SessionParams(Payload);

				if (
					Params &&
					typeof Params === "object" &&
					(Params.id !== undefined ||
						Params.sessionId !== undefined)
				) {
					HandleCreateOrUpdate({
						...Params,

						type: "inputBox",

						visible: true,
					});
				}
			},
		],
	];

	for (const [Channel, Handler] of SessionAliases) {
		await Register(Channel, Handler);
	}

	// ---- URI handler dispatch ----
	//
	// Deep-link delivery from the OS is not wired by Wind/Mountain yet; this
	// listener is ready for a `sky://uri/handle` emit and forwards the URI to
	// Cocoon's `uri.handle` reverse route, which resolves the registered
	// extension handler from its captured handle.
	const HandleUriDispatch = (Payload: any): void => {
		try {
			const Inner =
				Payload &&
				typeof Payload === "object" &&
				Payload.Payload &&
				typeof Payload.Payload === "object"
					? Payload.Payload
					: Payload;

			const Uri =
				typeof Inner === "string"
					? Inner
					: (Inner?.uri ??
						Inner?.url ??
						Inner?.Uri ??
						Inner?.URL);

			if (!Uri) return;

			const ExtensionId =
				Inner?.extensionId ??
				Inner?.extension ??
				Inner?.authority ??
				Inner?.ExtensionId;

			void CocoonRequest("uri.handle", {
				extensionId: ExtensionId,

				uri: Uri,
			});
		} catch {
			/* malformed deep links are ignored */
		}
	};

	await Register("sky://uri/handle", HandleUriDispatch);
};
