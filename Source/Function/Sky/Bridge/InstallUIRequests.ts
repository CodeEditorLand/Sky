/**
 * # Sky/Source/Function/Sky/Bridge/InstallUIRequests.ts: answers Mountain UI request channels and resolves them back over `ResolveUIRequest`.
 *
 * @module Bridge/InstallUIRequests
 *
 * ## Contract
 *
 * - Default export `(Dependencies) -> Promise<void>` registers handlers for `SkyEvent.UIShowMessageRequest`, `SkyEvent.InputBoxShow` and `SkyEvent.QuickPickShow`, plus the literal hide wires `sky://quickpick/hide` and `sky://input-box/hide` (`SkyEvent.QuickPickHide` / `SkyEvent.InputBoxHide` in the catalog; the literals are used so the bridge still registers when the Wind `Target/` bundle predates the new enum entries). The show/hide pairs are the live Mountain channels (`sky://input-box/show`, `sky://quickpick/show`, `sky://input-box/hide`, `sky://quickpick/hide`) and replace the removed legacy `sky://ui/show-input-box-request` / `sky://ui/show-quick-pick-request` aliases. `UIShowMessageRequest` stays live because `UserInterfaceProvider` and `WindowUI` still emit it.
 * - Every request carrying a `RequestIdentifier` MUST be answered with `ResolveUIRequest(RequestIdentifier, Result)`; message requests resolve the clicked action title or `null` (Mountain maps the title to the ext host's numeric handle), input boxes resolve the entered string or `undefined`, quick picks resolve the selected item(s) or `null`.
 * - Show-message requests with actions prefer `__CEL_SERVICES__.Notification.notify` with a 60 s null fallback, then fall back to `window.confirm`/`window.prompt`; requests without actions also use `__CEL_SERVICES__.Notification.notify` (with the normalized `source` and numeric severity) and resolve `null`, falling back to `ShowNotification` only when the service is unavailable. Actions may be plain titles or `{ title, isCloseAffordance }` objects and keep the offered order; the options may also be the bare action array. Clicking an `isCloseAffordance` action, or closing the notification without clicking, resolves `null` (the ext host's dismissed/`undefined` result).
 * - Message options `detail`, `modal` and `title` are forwarded: a `modal: true` message with the workbench `__CEL_SERVICES__.Dialog.prompt` service renders an `IDialogService.prompt` with the `detail` text and the offered buttons (the pressed title resolves back, `isCloseAffordance`/cancel resolves `null`); without the service it falls through to the notification path. A blank/missing message uses the detail as the body, else `FIDDEE needs your attention.`; the detail is only attached as the secondary text when a non-empty message exists, so it is never shown twice. Blank action titles display `OK`/`Option N` while the original title still resolves back.
 * - Message options `useCustom` and `notificationId` are read from the merged options (camelCase/PascalCase, including a nested `options` object): `useCustom: true` adds `custom: true` to the modal `Dialog.prompt` (the only place upstream VS Code consumes it). `notificationId` is kept in `MessageActionPayload`/`ShowMessageRequest` typing and read here, but is not attached to `INotificationService.notify`: the workbench notification service accepts neither `notificationId` nor `useCustom`, and upstream only passes `notificationId` to the allowlisted `extensionNotificationTelemetry` helper, which is not exposed through `__CEL_SERVICES__` (see Limits).
 * - Input-box requests prefer `__CEL_SERVICES__.QuickInput.createInputBox`, then fall back to `window.prompt`; the workbench widget receives `title`, `placeholder`/`placeHolder`, `prompt`, `value`, `valueSelection`, `password`/`isPassword` and `ignoreFocusOut`. Quick-pick requests prefer `createQuickPick`, then fall back to `Relay("cel:quickpick:show", ...)` with a 30 s timer and a `cel:quickpick:resolve` listener.
 * - Quick-pick item icons: `MapItems` maps an ext-host `iconPath` ThemeIcon to `iconClass` via `ThemeIcon.asClassName` rules (a `~modifier` suffix becomes a separate `codicon-modifier-<name>` class) and a URI icon to `{ dark, light }` `iconPath`; the one-shot `sky://quickpick/show` handler assigns `MapItems(Items)` to the workbench picker so `showQuickPick` entries keep their icons.
 * - Live ext-host quick input is driven by long-polling the `quickInput.poll` reverse route (`cocoon:request`): `show` opens a one-shot quick pick (items arriving later via `setItems`), `input` opens a one-shot input box whose value is validated through `quickInput.validate` and applied to `validationMessage`/`severity`, `createOrUpdate` opens/updates a live quick pick or input box session, and `dispose` tears it down. Both live quick-pick and input-box updates apply `valueSelection` only as a valid non-negative integer `[start, end]` pair and `busy` only as a boolean, so malformed snapshot fields are ignored while `busy: false` and `[0, 0]` still apply. Selection/hide/value/button/active/selection/item-button events are sent back as `cocoon:notify` `quickInput.*` notifications; one-shot results resolve through `quickInput.resolveShow` / `quickInput.resolveInput`.
 * - Quick-input hide/dispose: `sky://quickpick/hide` and `sky://input-box/hide` carry `{ id, sessionId, type, visible: false, dispose }` (emitted by `WindowProvider.HideQuickInput` with `dispose: false` and by `DisposeQuickInput` with `dispose: true`). `dispose: false` calls `hide()` on the live picker/box and keeps the session in `LiveSessions` so a later show reuses it; `dispose: true` removes the session and calls `dispose()`. A payload with no finite `id`/`sessionId` is ignored. The 19 forward-compatible `sky://ui/quick-pick/*`/`sky://ui/input-box/*` and `sky://quickpick/*`/`sky://input-box/*` session alias listeners (`createOrUpdate`, `setItems`, `setError`, `show`, `dispose`, `input`) were removed after verifying no Mountain/Vine emitter or `SkyEvent` variant exists for them (only `sky://quickpick/show|hide` and `sky://input-box/show|hide` are emitted); add an emitter and a `SkyEvent` variant together if a new wire is ever needed.
 *
 * ## Limits
 *
 * - The legacy passive show-message shape (`{ severity, message, actions }` without `RequestIdentifier`) only calls `ShowNotification` and sends no resolve.
 * - `window.confirm`/`window.prompt` and the DOM quick-pick path are blocking/synchronous browser dialogs; the DOM quick-pick resolves from items marked `picked` if no `cel:quickpick:resolve` arrives.
 * - Service calls are wrapped in `try`/`catch` and fall through to the browser fallback on error.
 * - Polling only starts when a Tauri invoke function exists; a failed poll backs off 500 ms and retries. If Cocoon's `Protocol/Relay` never forwards quick-open calls (for example before the ext-host handshake), one-shot `$show`/`$input` calls fall back to the 120 s cancellation timeout in Cocoon.
 * - `INotificationService.notify` has no `useCustom` or `notificationId` input, and upstream's extension-notification telemetry helper is not on `__CEL_SERVICES__`, so a non-modal message's `useCustom` hint and every message's `notificationId` hint have no workbench toast effect in Sky; they are parsed and typed but only the modal `custom: true` hint is forwarded.
 * - OS deep-link delivery is owned by Mountain's `Binary::DeepLink::Route`, which emits `sky://command/execute` for `workbench.action.url.openUrl`; this installer does not register a `sky://uri/handle` listener (the channel has no emitter and is absent from `SkyChannels.ts`). Cocoon's `uri.handle` reverse route remains the extension-URI-handler entry point when a caller supplies a handle or extension id.
 * - A hide/dispose payload for an unknown session id is ignored; the workbench widget's own `onDidHide` still reports `quickInput.onDidHide` to Cocoon.
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { HostInvoke } from "../../Polyfill/Host.js";

import { Relay } from "./Relay.js";

import {
	FirstNotificationSource,
	ResolveActionLabel,
	ResolveMessageDetail,
	ResolveMessageText,
	SeverityLevelOf,
} from "./Notification.js";

type InputBoxOptionsLike = InputBoxOptions & { placeholder?: string };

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
			const Call = HostInvoke();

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
			const Call = HostInvoke();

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

	/**
	 * Map an ext-host `IconPath` DTO to the codicon classes the workbench
	 * expects when it is a ThemeIcon. Mirrors `ThemeIcon.asClassName`: a
	 * `~modifier` suffix (e.g. `sync~spin`) becomes a separate
	 * `codicon-modifier-<name>` class instead of an invalid codicon id.
	 */
	const IconClassOf = (Icon: any): string | undefined => {
		if (!Icon || typeof Icon !== "object") return undefined;

		if (typeof Icon.id === "string" && Icon.id.length > 0) {
			const [Base, ...Modifiers] = Icon.id.split("~");

			if (!Base) return undefined;

			return [
				"codicon",

				`codicon-${Base}`,
				...Modifiers.map(
					(Modifier: string) => `codicon-modifier-${Modifier}`,
				),
			].join(" ");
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
				typeof Button?.handle === "number" ? Button.handle : undefined,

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
		return (Array.isArray(RawItems) ? RawItems : []).map(
			(Raw: any): QuickPickItemLike => {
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
			},
		);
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

	/**
	 * Normalise a live quick-pick/input-box `valueSelection` snapshot to the
	 * non-negative integer `[start, end]` pair the workbench widgets expect;
	 * malformed pairs are refused (matching the Rust DTO's validation).
	 */
	const NormalizeValueSelection = (
		Value: unknown,
	): [number, number] | undefined => {
		if (!Array.isArray(Value) || Value.length !== 2) return undefined;

		const [Start, End] = Value;

		if (
			typeof Start !== "number" ||
			typeof End !== "number" ||
			!Number.isInteger(Start) ||
			!Number.isInteger(End) ||
			Start < 0 ||
			End < 0
		) {
			return undefined;
		}

		return [Start, End];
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

			let Value = Params[Key] === null ? undefined : Params[Key];

			if (Key === "valueSelection") {
				if (Value === undefined) {
					Set(Key, undefined);

					continue;
				}

				const Selection = NormalizeValueSelection(Value);

				if (Selection !== undefined) Set(Key, Selection);

				continue;
			}

			if (Key === "busy") {
				if (typeof Value === "boolean" || Value === undefined) {
					Set(Key, Value);
				}

				continue;
			}

			// Live ext-host updates can carry blank prompt/placeholder/title
			// strings; keep the widget's guidance text non-empty.
			if (Key === "placeholder" && Kind === "quickPick") {
				Value = String(Value ?? "").trim() || "Select an item:";
			} else if (Key === "placeholder" && Kind === "inputBox") {
				Value = String(Value ?? "").trim();
			} else if (Key === "prompt" && Kind === "inputBox") {
				Value = String(Value ?? "").trim() || "Enter a value:";
			} else if (Key === "title" && Kind === "quickPick") {
				Value = String(Value ?? "").trim() || "Select";
			}

			Set(Key, Value);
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
				typeof Result.content === "string" ? Result.content : undefined;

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

		RequestID: number;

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

		InputRequests.delete(Request.RequestID);

		try {
			Request.Box.dispose();
		} catch {}

		void CocoonRequest("quickInput.resolveInput", {
			requestId: Request.RequestID,

			value: Value ?? null,
		});
	};

	const WireLiveQuickPick = (ID: number, Picker: QuickPickLike): void => {
		try {
			Picker.onDidAccept?.(() => {
				CocoonNotify("quickInput.onDidAccept", { sessionId: ID });
			});
		} catch {}

		try {
			Picker.onDidHide?.(() => {
				CocoonNotify("quickInput.onDidHide", { sessionId: ID });
			});
		} catch {}

		try {
			Picker.onDidChangeValue?.((Value) => {
				CocoonNotify("quickInput.onDidChangeValue", {
					sessionId: ID,

					value: Value,
				});
			});
		} catch {}

		try {
			Picker.onDidTriggerButton?.((Button: any) => {
				CocoonNotify("quickInput.onDidTriggerButton", {
					checked: Button?.toggle?.checked,

					handle: Button?.handle,

					sessionId: ID,
				});
			});
		} catch {}

		try {
			Picker.onDidChangeActive?.((Items) => {
				CocoonNotify("quickInput.onDidChangeActive", {
					handles: HandlesOfItems(Items),

					sessionId: ID,
				});
			});
		} catch {}

		try {
			Picker.onDidChangeSelection?.((Items) => {
				CocoonNotify("quickInput.onDidChangeSelection", {
					handles: HandlesOfItems(Items),

					sessionId: ID,
				});
			});
		} catch {}

		try {
			Picker.onDidTriggerItemButton?.((Event) => {
				CocoonNotify("quickInput.onDidTriggerItemButton", {
					checked: Event?.button?.toggle?.checked,

					handle: Event?.button?.handle,

					itemHandle: Event?.item?.handle,

					sessionId: ID,
				});
			});
		} catch {}
	};

	const WireLiveInputBox = (ID: number, Box: InputBoxLike): void => {
		try {
			Box.onDidAccept(() => {
				CocoonNotify("quickInput.onDidAccept", { sessionId: ID });
			});
		} catch {}

		try {
			Box.onDidHide(() => {
				CocoonNotify("quickInput.onDidHide", { sessionId: ID });
			});
		} catch {}

		try {
			Box.onDidChangeValue?.((Value) => {
				CocoonNotify("quickInput.onDidChangeValue", {
					sessionId: ID,

					value: Value,
				});
			});
		} catch {}

		try {
			Box.onDidTriggerButton?.((Button: any) => {
				CocoonNotify("quickInput.onDidTriggerButton", {
					checked: Button?.toggle?.checked,

					handle: Button?.handle,

					sessionId: ID,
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

			const RawPlaceHolder = String(
				Options?.placeHolder ?? Options?.placeholder ?? "",
			).trim();

			Picker.title = String(Options?.title ?? "").trim() || "Select";

			Picker.placeholder = RawPlaceHolder || "Select an item:";

			Picker.prompt = String(Options?.prompt ?? "").trim() || undefined;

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
				const Handles = HandlesOfItems(
					Array.isArray(Picker.selectedItems)
						? Picker.selectedItems
						: [],
				);

				ResolveShow(
					Session,

					Picker.canSelectMany ? Handles : (Handles[0] ?? null),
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
		RequestID: number,

		Options: any,

		Validate: boolean,
	): void => {
		const QI = QuickInputService();

		if (!QI || typeof QI.createInputBox !== "function") {
			void CocoonRequest("quickInput.resolveInput", {
				requestId: RequestID,

				value: null,
			});

			return;
		}

		try {
			const Box = QI.createInputBox() as InputBoxLike;

			const RawPlaceHolder = String(
				Options?.placeHolder ?? Options?.placeholder ?? "",
			).trim();

			Box.title = String(Options?.title ?? "").trim();

			Box.password = !!(Options?.password ?? Options?.isPassword);

			Box.placeholder = RawPlaceHolder;

			// Never open an input box with an empty prompt: fall back to the
			// placeholder and then to a generic instruction.
			Box.prompt =
				String(Options?.prompt ?? "").trim() ||
				RawPlaceHolder ||
				"Enter a value:";

			Box.value = String(Options?.value ?? "");

			if (Array.isArray(Options?.valueSelection)) {
				Box.valueSelection = Options.valueSelection;
			}

			Box.ignoreFocusOut = !!(
				Options?.ignoreFocusLost ?? Options?.ignoreFocusOut
			);

			const Request: InputRequest = {
				Box,

				RequestID,

				Resolved: false,
			};

			InputRequests.set(RequestID, Request);

			Box.onDidAccept(() => {
				if (!Validate) {
					ResolveInputRequest(Request, Box.value ?? "");

					return;
				}

				void ValidateInputBox(Box, Box.value ?? "").then((Result) => {
					if (!IsValidationError(Result)) {
						ResolveInputRequest(Request, Box.value ?? "");
					}
				});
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
				requestId: RequestID,

				value: null,
			});
		}
	};

	/** Apply one live `$createOrUpdate` update, creating the session on first use. */
	const HandleCreateOrUpdate = (Params: any): void => {
		if (!Params || typeof Params !== "object") return;

		const ID = Number(Params.id ?? Params.sessionId);

		if (!Number.isFinite(ID)) return;

		let Session = LiveSessions.get(ID);

		if (!Session) {
			const QI = QuickInputService();

			if (!QI) return;

			const Kind: "inputBox" | "quickPick" =
				Params.type === "inputBox" ? "inputBox" : "quickPick";

			if (Kind === "quickPick") {
				if (typeof QI.createQuickPick !== "function") return;

				const Picker = QI.createQuickPick() as QuickPickLike;

				WireLiveQuickPick(ID, Picker);

				Session = { Kind, Picker };
			} else {
				if (typeof QI.createInputBox !== "function") return;

				const Box = QI.createInputBox() as InputBoxLike;

				WireLiveInputBox(ID, Box);

				Session = { Box, Kind };
			}

			LiveSessions.set(ID, Session);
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
									Event.error?.message ?? Event.error ?? "",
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
				const SessionID = Number(Event.sessionId);

				const Live = LiveSessions.get(SessionID);

				if (Live) {
					LiveSessions.delete(SessionID);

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

		void (async (): Promise<void> => {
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
		})();
	};

	if (typeof HostInvoke() === "function") {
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

			const RawMessage = Inner?.Message ?? Inner?.message ?? "";

			const BaseOptions = Inner?.Options ?? Inner?.options ?? {};

			const ExtraOptions = Inner?.MessageOptions ?? Inner?.messageOptions;

			const Options =
				ExtraOptions &&
				typeof ExtraOptions === "object" &&
				!Array.isArray(ExtraOptions) &&
				BaseOptions &&
				typeof BaseOptions === "object" &&
				!Array.isArray(BaseOptions)
					? {
							...(ExtraOptions as Record<string, any>),
							...(BaseOptions as Record<string, any>),
						}
					: BaseOptions;

			const OptionsRecord =
				Options &&
				typeof Options === "object" &&
				!Array.isArray(Options)
					? (Options as Record<string, any>)
					: {};

			const Detail =
				OptionsRecord?.["detail"] ??
				OptionsRecord?.["Detail"] ??
				OptionsRecord?.["options"]?.["detail"] ??
				undefined;

			const Modal =
				OptionsRecord?.["modal"] ??
				OptionsRecord?.["Modal"] ??
				OptionsRecord?.["options"]?.["modal"] ??
				false;

			const Title =
				OptionsRecord?.["title"] ??
				OptionsRecord?.["Title"] ??
				OptionsRecord?.["options"]?.["title"];

			// Ext-host `MainThreadMessageOptions` hints. `useCustom` is only
			// meaningful for modal dialogs (forwarded below as `custom: true`);
			// `notificationId` is telemetry-only upstream and has no
			// `INotificationService.notify` field to carry it.
			const UseCustom =
				OptionsRecord?.["useCustom"] ??
				OptionsRecord?.["UseCustom"] ??
				OptionsRecord?.["options"]?.["useCustom"] ??
				false;

			// Read for forward-compatibility: upstream VS Code only hands this
			// to extension-notification telemetry, and the workbench
			// `INotificationService.notify` input has no matching field.
			void (
				OptionsRecord?.["notificationId"] ??
				OptionsRecord?.["NotificationId"] ??
				OptionsRecord?.["options"]?.["notificationId"]
			);

			// Ext-host `MainThreadMessageOptions.source` is `{ identifier, label }`;
			// the workbench `INotification.source` accepts a string or `{ id, label }`.
			const Source = FirstNotificationSource(
				OptionsRecord?.["source"],

				OptionsRecord?.["Source"],

				OptionsRecord?.["options"]?.["source"],
			);

			const Message = ResolveMessageText(RawMessage, Detail);

			// A detail-only payload promotes the detail to the body above; it
			// must not also be passed as the secondary detail text.
			const ExtraDetail = ResolveMessageDetail(RawMessage, Detail);

			const RawActions =
				Options?.Actions ??
				Options?.actions ??
				(Array.isArray(Options) ? Options : undefined);

			const Actions: Array<{
				title: string;

				isCloseAffordance?: boolean;
			}> = Array.isArray(RawActions)
				? (
						RawActions as Array<
							| { title?: string; isCloseAffordance?: boolean }
							| string
						>
					)
						.map((Entry) =>
							typeof Entry === "string"
								? { title: Entry }
								: Entry,
						)
						.filter(
							(
								Entry,
							): Entry is {
								title: string;

								isCloseAffordance?: boolean;
							} => typeof Entry?.title === "string",
						)
				: [];

			// Modal messages (`MainThreadMessageOptions.modal`) render through
			// the workbench `IDialogService.prompt` with the `detail` text and
			// the offered buttons; the pressed button's title resolves back to
			// Mountain, which maps it to the ext host's numeric handle.
			const DialogSvc =
				globalThis.__CEL_SERVICES__?.Dialog ??
				globalThis.__CEL_SERVICES__?.DialogService;

			if (
				Modal === true &&
				DialogSvc &&
				typeof DialogSvc.prompt === "function"
			) {
				try {
					const PromptType =
						(
							{
								error: "error",
								info: "info",
								warn: "warning",
								warning: "warning",
							} satisfies Record<string, string>
						)[String(Severity).toLowerCase()] ?? "info";

					const Close = Actions.find(
						(A) => A.isCloseAffordance === true,
					);

					const Buttons = Actions.filter(
						(A) => A.isCloseAffordance !== true,
					).map((A, Index) => ({
						label: ResolveActionLabel(A.title, Index, "OK"),
						run: () => A.title,
					}));

					const Prompt: Record<string, unknown> = {
						buttons: Buttons,
						message: Message,
						type: PromptType,
					};

					if (ExtraDetail !== undefined) {
						Prompt["detail"] = ExtraDetail;
					}

					if (typeof Title === "string" && Title.trim().length > 0) {
						Prompt["title"] = Title.trim();
					}

					if (UseCustom === true) {
						Prompt["custom"] = true;
					}

					if (Close) {
						Prompt["cancelButton"] = {
							label: ResolveActionLabel(Close.title, 0, "Cancel"),
							run: () => null,
						};
					} else if (Buttons.length > 0) {
						Prompt["cancelButton"] = true;
					}

					const RequestID = String(Raw.RequestIdentifier);

					void Promise.resolve(DialogSvc.prompt(Prompt)).then(
						(Result: any) => {
							const Selected =
								Result && typeof Result === "object"
									? Result.result
									: Result;

							void ResolveUIRequest(
								RequestID,

								typeof Selected === "string" ? Selected : null,
							);
						},

						() => {
							void ResolveUIRequest(RequestID, null);
						},
					);

					return;
				} catch {
					/* fall through to the notification path */
				}
			}

			if (Actions.length === 0) {
				// Message-only requests are the common case for language-server
				// errors (`showErrorMessage(message)`). Drive the workbench
				// notification service so they reach the Notifications Center
				// with the owning extension's source and severity; the legacy
				// DOM toast is only a fallback when the service is unavailable.
				const NotificationSvc =
					globalThis.__CEL_SERVICES__?.Notification;

				if (
					NotificationSvc &&
					typeof NotificationSvc.notify === "function"
				) {
					try {
						NotificationSvc.notify({
							message: Message,
							severity: SeverityLevelOf(Severity),
							source: Source,
						});

						void ResolveUIRequest(Raw.RequestIdentifier, null);

						return;
					} catch {
						/* fall through to the DOM toast */
					}
				}

				ShowNotification(Severity, Message, []);

				void ResolveUIRequest(Raw.RequestIdentifier, null);

				return;
			}

			// Prefer INotificationService for proper VS Code notification
			// toasts with clickable action buttons. `INotificationService.notify`
			// has no `useCustom`/`notificationId` fields: upstream uses
			// `useCustom` only for modal dialogs and `notificationId` only as
			// allowlisted extension telemetry metadata (helper not exposed to
			// Sky), so those hints cannot be passed here.
			const NotificationSvc = globalThis.__CEL_SERVICES__?.Notification;

			if (
				NotificationSvc &&
				typeof NotificationSvc.notify === "function"
			) {
				try {
					const Level = SeverityLevelOf(Severity);

					const RequestID = Raw.RequestIdentifier;

					let Resolved = false;

					let FallbackTimer: number | undefined;

					// Disposable returned by `INotificationHandle.onDidClose`.
					// Upstream dev builds track disposables with
					// `GCBasedDisposableTracker`; dropping this subscription
					// reports `[LEAKED DISPOSABLE]` once the notification is
					// collected. Release it as soon as the request settles.
					let CloseSubscription: { dispose?: () => void } | undefined;

					const ResolveOnce = (Title: string | null) => {
						if (Resolved) return;

						Resolved = true;

						if (FallbackTimer !== undefined) {
							window.clearTimeout(FallbackTimer);
						}

						CloseSubscription?.dispose?.();

						CloseSubscription = undefined;

						void ResolveUIRequest(RequestID, Title);
					};

					const NotificationHandle = NotificationSvc.notify({
						actions: {
							primary: Actions.map(
								(
									A: {
										title: string;

										isCloseAffordance?: boolean;
									},

									Index: number,
								) => ({
									checked: false,
									class: undefined,
									enabled: true,
									id: `cel-msg-action-${Index}`,
									label: ResolveActionLabel(
										A.title,

										Index,

										"OK",
									),
									run: () =>
										ResolveOnce(
											A.isCloseAffordance === true
												? null
												: A.title,
										),
									tooltip: ResolveActionLabel(
										A.title,

										Index,

										"OK",
									),
								}),
							),
						},
						message: Message,
						severity: Level,
						source: Source,
					}) as unknown as
						| {
								onDidClose?: (
									Listener: () => void,
								) => { dispose?: () => void } | undefined;
						  }
						| undefined;

					// Timeout fallback - if the toast is dismissed without
					// clicking a button, resolve null after 60 s so Mountain
					// doesn't hang. Cleared inside ResolveOnce when a button
					// click resolves first.
					FallbackTimer = window.setTimeout(
						() => ResolveOnce(null),

						60_000,
					);

					// Closing the toast without clicking an action is a
					// dismiss: resolve null immediately instead of waiting for
					// the fallback timer.
					try {
						const Subscription = NotificationHandle?.onDidClose?.(
							() => ResolveOnce(null),
						);

						if (
							Subscription &&
							typeof Subscription.dispose === "function"
						) {
							CloseSubscription = Subscription;

							// A handle that was already closed may fire the
							// listener synchronously during subscription.
							if (Resolved) {
								CloseSubscription.dispose?.();

								CloseSubscription = undefined;
							}
						}
					} catch {
						/* handle without onDidClose: the fallback still resolves */
					}

					return;
				} catch {
					// Fall through to prompt fallback
				}
			}

			// Prompt fallback
			let Picked: string | null = null;

			const FirstAction = Actions[0];

			const FirstTitle = FirstAction?.title ?? "";

			const FirstLabel = ResolveActionLabel(FirstTitle, 0, "OK");

			if (Actions.length === 1) {
				if (
					window.confirm(`${Message}

(${FirstLabel})`)
				) {
					Picked =
						FirstAction?.isCloseAffordance === true
							? null
							: FirstTitle;
				}
			} else {
				const Choices = Actions.map((A, Index) => ({
					Action: A,

					Display: ResolveActionLabel(A.title, Index, "OK"),
				}));

				const Choice = window.prompt(
					`${Message}

Choose: ${Choices.map((Each) => Each.Display).join(" / ")}`,

					FirstLabel,
				);

				const Chosen = Choice
					? Choices.find(
							(Each) =>
								Each.Display === Choice ||
								Each.Action.title === Choice,
						)
					: undefined;

				if (Chosen) {
					Picked =
						Chosen.Action.isCloseAffordance === true
							? null
							: Chosen.Action.title;
				}
			}

			void ResolveUIRequest(String(Raw?.RequestIdentifier ?? ""), Picked);

			return;
		}

		// Legacy passive shape - still used by telemetry / toast channels.
		const LegacyMessage = ResolveMessageText(
			Raw?.message ?? (Raw as any)?.Message,

			(Raw as any)?.detail ?? (Raw as any)?.Detail,
		);

		ShowNotification(
			Raw?.severity ?? "info",

			LegacyMessage,

			Raw?.actions,
		);
	});

	await Register(
		SkyEvent.InputBoxShow,

		(Raw: unknown) => {
			const Envelope = Raw as {
				RequestIdentifier?: string;

				Payload?: Record<string, unknown>;

				nonce?: string;

				Nonce?: string;

				args?: unknown;

				Args?: unknown;
			};

			const RequestIdentifier =
				Envelope.RequestIdentifier ?? Envelope.nonce ?? Envelope.Nonce;

			const Payload = Envelope.Payload;

			if (!RequestIdentifier) {
				const Session = (Payload ?? Raw) as Record<string, any>;

				if (
					Session &&
					typeof Session === "object" &&
					(Session["id"] !== undefined ||
						Session["sessionId"] !== undefined)
				) {
					HandleCreateOrUpdate({
						...Session,

						type: "inputBox",

						visible: Session["visible"] ?? true,
					});
				}

				return;
			}

			// WindowUI's `Window.ShowInputBox` emits `{ nonce, args: [options] }`;
			// UserInterfaceProvider emits `{ RequestIdentifier, Payload: options }`.
			let Options: InputBoxOptionsLike = (Payload ??
				{}) as InputBoxOptionsLike;

			const Args = Envelope.args ?? Envelope.Args;

			const UnwrapInputOptions = (Value: any): InputBoxOptionsLike => {
				if (
					Value &&
					typeof Value === "object" &&
					!Array.isArray(Value) &&
					!("title" in Value) &&
					!("prompt" in Value) &&
					!("value" in Value) &&
					!("placeHolder" in Value) &&
					!("placeholder" in Value) &&
					!("password" in Value) &&
					!("isPassword" in Value) &&
					!("ignoreFocusOut" in Value) &&
					Value.options &&
					typeof Value.options === "object" &&
					!Array.isArray(Value.options)
				) {
					return Value.options as InputBoxOptionsLike;
				}

				return Value as InputBoxOptionsLike;
			};

			if (!Payload && Array.isArray(Args)) {
				let FoundObject = false;

				for (let Index = Args.length - 1; Index >= 0; Index -= 1) {
					const Candidate = Args[Index];

					if (
						Candidate &&
						typeof Candidate === "object" &&
						!Array.isArray(Candidate)
					) {
						Options = UnwrapInputOptions(Candidate);

						FoundObject = true;

						break;
					}
				}

				if (!FoundObject) {
					const Prompt = Args.find(
						(Each) => typeof Each === "string",
					);

					if (typeof Prompt === "string") {
						Options = { prompt: Prompt };
					}
				}
			} else if (!Payload && Args && typeof Args === "object") {
				Options = UnwrapInputOptions(Args);
			}

			Options = UnwrapInputOptions(Options);

			const RawPlaceHolder = String(
				Options?.PlaceHolder ??
					Options?.placeHolder ??
					Options?.placeholder ??
					"",
			).trim();

			// Both the workbench widget and the window.prompt fallback receive
			// a non-empty prompt: the caller's prompt, else its placeholder,
			// else a generic instruction.
			const PromptText =
				String(Options?.Prompt ?? Options?.prompt ?? "").trim() ||
				RawPlaceHolder ||
				"Enter a value:";

			// Prefer IQuickInputService.createInputBox() for a native VS Code
			// input box experience. Falls back to window.prompt() when the
			// workbench service isn't available yet.
			const QI = globalThis.__CEL_SERVICES__?.QuickInput;

			if (QI && typeof QI.createInputBox === "function") {
				try {
					const IB = QI.createInputBox();

					IB.placeholder = RawPlaceHolder;

					IB.prompt = PromptText;

					IB.value = Options?.Value ?? Options?.value ?? "";

					const ValueSelection =
						Options?.ValueSelection ?? Options?.valueSelection;

					if (Array.isArray(ValueSelection)) {
						IB.valueSelection = ValueSelection as [number, number];
					}

					IB.password = !!(
						Options?.Password ??
						Options?.password ??
						Options?.isPassword
					);

					IB.title = String(
						Options?.Title ?? Options?.title ?? "",
					).trim();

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
				PromptText,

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
					(Session["id"] !== undefined ||
						Session["sessionId"] !== undefined)
				) {
					HandleCreateOrUpdate({
						...Session,

						type: "quickPick",

						visible: Session["visible"] ?? true,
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
						String(
							Options?.PlaceHolder ??
								Options?.placeHolder ??
								Options?.Placeholder ??
								"",
						).trim() || "Select an item:";

					Picker.title =
						String(Options?.Title ?? Options?.title ?? "").trim() ||
						"Select";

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

					// Normalise items to the shape IQuickInputService expects,
					// including ThemeIcon classes (`iconClass`) and icon paths
					// (`iconPath`) so one-shot `showQuickPick` entries keep their
					// icons like live quick-input sessions do.
					Picker.items = MapItems(Items);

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

	// ---- Dedicated hide/dispose channels ----
	//
	// Mountain's `WindowProvider` emits these instead of re-emitting the show
	// channel with `visible: false`:
	// - `HideQuickInput` -> `{ id, sessionId, type, visible: false, dispose: false }`
	// - `DisposeQuickInput` -> the same payload with `dispose: true` and the
	//   session removed from Mountain state.
	const HideInner = (Payload: any): any =>
		Payload &&
		typeof Payload === "object" &&
		!Array.isArray(Payload) &&
		Payload.Payload &&
		typeof Payload.Payload === "object"
			? Payload.Payload
			: Payload;

	const HideSessionIdFrom = (Payload: any): number => {
		if (Array.isArray(Payload)) return Number(Payload[0]);

		const Inner = HideInner(Payload);

		return Number(
			Inner?.sessionId ?? Inner?.id ?? Inner?.SessionId ?? Inner?.Id,
		);
	};

	/** Hides or disposes one live quick-input session by id. */
	const CloseLiveSession = (SessionID: number, Dispose: boolean): void => {
		const Session = LiveSessions.get(SessionID);

		if (!Session) return;

		const Target: any = Session.Picker ?? Session.Box;

		try {
			if (Dispose) {
				LiveSessions.delete(SessionID);

				Target?.dispose?.();
			} else {
				Target?.hide?.();
			}
		} catch {
			/* widget may already be disposed */
		}
	};

	/** Handles `sky://quickpick/hide` and `sky://input-box/hide`. */
	const HandleHide = (Payload: any): void => {
		const SessionID = HideSessionIdFrom(Payload);

		if (!Number.isFinite(SessionID)) return;

		const Inner = HideInner(Payload);

		CloseLiveSession(SessionID, !!(Inner?.dispose ?? Inner?.disposed));
	};

	await Register("sky://quickpick/hide", HandleHide);

	await Register("sky://input-box/hide", HandleHide);
};
