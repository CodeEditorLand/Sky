import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

/**
 * # Sky/Source/Function/Sky/Bridge/InstallSimpleRelays.ts: one-line DOM relays for the long tail of Mountain → Sky channels
 *
 * @module Sky/Bridge/InstallSimpleRelays
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: registers every channel in `Relays` and awaits each `Register` call.
 * - `MUST` re-dispatch each payload as a `cel:*` DOM `CustomEvent`; lifecycle phase changes are normalised to `{ phase: <number> }`.
 * - `NotificationShow` also calls `__CEL_SERVICES__.Notification.notify` with a numeric severity; a payload whose `options.modal` is true renders through `__CEL_SERVICES__.Dialog.prompt` with `options.detail` instead. A blank/missing message uses the detail as the body, else `FIDDEE needs your attention.`; the detail is only attached as the secondary text when a non-empty message exists, so it is never shown twice. `LanguagesSetDocumentLanguage` calls `Monaco.editor.setModelLanguage`; `LanguageConfigure` calls `Monaco.languages.setLanguageConfiguration`.
 * - `DialogOpen` / `DialogSave` answer Mountain's `{ nonce, args }` (WindowUI) and `{ RequestIdentifier, Payload: { args } }` (UserInterfaceProvider) UI requests. They map the dialog options (`title`, `defaultUri`/`defaultPath`, `filters` map/array or `filterList`, `canSelectFiles`/`canSelectFolders`/`canSelectMany` or Electron `properties`, `openLabel`/`saveLabel`) onto the workbench `__CEL_SERVICES__.FileDialog.showOpenDialog` / `showSaveDialog` (or `FileDialogService`) and resolve the pending request with the chosen path array (or `[]`) and path string (or `null`). When the workbench service is unavailable or throws, they invoke `dialog:showOpenDialog` / `dialog:showSaveDialog` through `MountainIPCInvoke` with the normalized options; a failed invoke reports through `ToMountain` and still resolves the request so the caller never hangs.
 * - `TreeViewReveal` only relays `cel:tree-view:reveal`; `Bridge.ts` owns the `sky://tree-view/reveal` registration and opens the view, and `InstallTreeView` reveals the item from the DOM event.
 * - `NotificationProgressBegin`, `NotificationProgressUpdate` and `NotificationProgressEnd` are intentionally absent: `InstallProgressTerminalWorkSpace` owns those channels and routes them into the workbench progress handlers.
 * - `StatusBarSetMessage` is intentionally absent: `InstallStatusbar` owns it so the message renders through the workbench status bar and its auto-hide timer.
 * - `QuickPickShow` and `InputBoxShow` are intentionally absent: `InstallUIRequests` owns those channels so the workbench `QuickInput` service opens and `ResolveUIRequest` answers Mountain.
 * - `MUST NOT` throw when `__CEL_SERVICES__`, `monaco` or a workbench service is missing (mechanism: `try`/`catch`).
 *
 * ## Limits
 *
 * - Does not handle notification actions or progress cancellation.
 * - Does not guarantee that a DOM listener exists for any `cel:*` event.
 * - The native dialog fallback depends on a Tauri invoke; a missing bridge reports through `ToMountain` and resolves the pending request with `[]`/`null` so the caller is never left waiting. The workbench `IFileDialogService` path converts URI results to filesystem paths, so non-file (remote) URIs degrade to their `path` text.
 * - `openLabel`/`saveLabel` reach the workbench `IFileDialogService` (which maps them to Electron `buttonLabel`), but Mountain's native dialog handlers ignore `buttonLabel` because `tauri-plugin-dialog` has no button-label API; the platform default button text remains.
 *
 * Because: each channel is a thin relay with no routing logic; splitting them into separate modules would multiply trivial files.
 */
import { Invoke, InvokeMountain } from "../../Polyfill/Tauri.js";

import ToMountain from "./Diagnostic.js";

import {
	NormalizeNotificationSource,
	ResolveMessageDetail,
	ResolveMessageText,
} from "./Notification.js";

import { Relay, SimpleRelay, type Handler } from "./Relay.js";

/** Normalise the phase payload (number, `{ phase }` or `{ Phase }`) and relay it. */
const PhaseRelay: Handler = (Payload: any): void => {
	Relay("cel:lifecycle:phaseChanged", {
		phase:
			typeof Payload === "number"
				? Payload
				: typeof Payload?.phase === "number"
					? Payload.phase
					: typeof Payload?.Phase === "number"
						? Payload.Phase
						: 0,
	});
};

/**
 * Map a Cocoon-side severity string to VS Code's `Severity` enum value
 * (`Ignore=0`, `Info=1`, `Warning=2`, `Error=3`). `INotificationService`'s
 * `notify(notification)` reads the `severity` field as a number; passing a
 * string makes the workbench fall back to `Info` and drops the
 * `error`/`warning` styling for `showErrorMessage` calls.
 */
const SeverityFromString = (Raw: unknown): number => {
	if (typeof Raw === "number") return Raw;

	const DecodedText = String(Raw ?? "").toLowerCase();

	if (DecodedText === "error") return 3;

	if (DecodedText === "warning" || DecodedText === "warn") return 2;

	return 1;
};

/** Relay a notification and drive the live workbench toast when possible. */
const NotificationShowHandler: Handler = (Payload: any): void => {
	Relay("cel:notification:show", Payload);

	// Drive the live workbench toast directly so extensions that call
	// `vscode.window.showInformationMessage(...)` without action buttons
	// actually surface a notification - the prior CustomEvent-only relay
	// reached no UI surface in production.
	try {
		const Svc = (globalThis as any).__CEL_SERVICES__?.Notification;

		const Severity = SeverityFromString(
			Payload?.severity ?? Payload?.Severity,
		);

		const Options = Payload?.options ?? Payload?.Options ?? Payload ?? {};

		const Modal =
			Options?.modal ??
			Options?.Modal ??
			Options?.options?.modal ??
			Payload?.modal ??
			Payload?.Modal ??
			false;

		const Detail =
			Options?.detail ??
			Options?.Detail ??
			Options?.options?.detail ??
			Payload?.detail ??
			Payload?.Detail;

		const RawMessage =
			Payload?.message ?? Payload?.Message ?? Payload?.text ?? "";

		const Message = ResolveMessageText(RawMessage, Detail);

		// A detail-only payload promotes the detail to the body above; it must
		// not also be passed as the secondary detail text.
		const ExtraDetail = ResolveMessageDetail(RawMessage, Detail);

		const Source = NormalizeNotificationSource(
			Payload?.source ??
				Payload?.Source ??
				Options?.source ??
				Options?.Source ??
				Payload?.extension,
		);

		const DialogSvc =
			(globalThis as any).__CEL_SERVICES__?.Dialog ??
			(globalThis as any).__CEL_SERVICES__?.DialogService;

		if (
			Modal === true &&
			DialogSvc &&
			typeof DialogSvc.prompt === "function"
		) {
			const Prompt: Record<string, unknown> = {
				message: Message,

				type:
					Severity === 3
						? "error"
						: Severity === 2
							? "warning"
							: "info",
			};

			if (ExtraDetail !== undefined) {
				Prompt["detail"] = ExtraDetail;
			}

			try {
				void Promise.resolve(DialogSvc.prompt(Prompt)).catch(() => {});

				return;
			} catch {
				/* fall through to the notification */
			}
		}

		Svc?.notify?.({
			message: Message,
			severity: Severity,
			silent: Payload?.silent === true,
			source: Source,
			sticky: Payload?.sticky === true,
		});
	} catch {
		/* swallow - notification service may not be live yet */
	}
};

/** Resolve one pending Mountain UI request (`ResolveUIRequest` Tauri command). */
const ResolveDialogRequest = (RequestID: string, Result: unknown): void => {
	if (!RequestID) return;

	try {
		void Invoke("ResolveUIRequest", { RequestID, Result }).catch(
			(Error) => {
				ToMountain(
					"sky-bridge",

					`[SkyBridge] dialog resolve failed id=${RequestID}`,

					Error,
				);
			},
		);
	} catch (Error) {
		ToMountain(
			"sky-bridge",

			`[SkyBridge] dialog resolve failed id=${RequestID}`,

			Error,
		);
	}
};

/** Unwraps the `{ RequestIdentifier, Payload: { args } }` request envelope. */
const DialogInner = (Payload: any): any =>
	Payload &&
	typeof Payload === "object" &&
	Payload.Payload &&
	typeof Payload.Payload === "object" &&
	!Array.isArray(Payload.Payload)
		? Payload.Payload
		: Payload;

/** The nonce/request id Mountain registered for a `sky://dialog/*` request. */
const DialogRequestID = (Payload: any): string => {
	const Inner = DialogInner(Payload);

	return String(
		Payload?.nonce ??
			Payload?.Nonce ??
			Payload?.RequestIdentifier ??
			Payload?.requestIdentifier ??
			Inner?.nonce ??
			Inner?.Nonce ??
			Inner?.RequestIdentifier ??
			"",
	);
};

/** The options object carried by a `sky://dialog/*` payload. */
const DialogOptions = (Payload: any): Record<string, any> => {
	const Inner = DialogInner(Payload);

	const Args = Inner?.args ?? Inner?.Args ?? Inner?.arguments;

	const Keys = [
		"title",

		"defaultPath",

		"defaultUri",

		"filters",

		"filterList",

		"openLabel",

		"saveLabel",

		"canSelectFiles",

		"canSelectFolders",

		"canSelectMany",

		"properties",
	];

	const Unwrap = (Value: any): Record<string, any> => {
		if (
			Value &&
			typeof Value === "object" &&
			!Array.isArray(Value) &&
			!Keys.some((Key) => Key in Value) &&
			Value.options &&
			typeof Value.options === "object" &&
			!Array.isArray(Value.options)
		) {
			return Value.options;
		}

		return Value;
	};

	const Candidates = Array.isArray(Args)
		? Args
		: Args === undefined || Args === null
			? []
			: [Args];

	for (let Index = Candidates.length - 1; Index >= 0; Index -= 1) {
		const Candidate = Candidates[Index];

		if (
			Candidate &&
			typeof Candidate === "object" &&
			!Array.isArray(Candidate)
		) {
			return Unwrap(Candidate);
		}
	}

	if (Inner && typeof Inner === "object" && !Array.isArray(Inner)) {
		if (Keys.some((Key) => Key in Inner)) return Inner;

		if (
			Inner.options &&
			typeof Inner.options === "object" &&
			!Array.isArray(Inner.options)
		) {
			return Inner.options;
		}
	}

	return {};
};

/** Services exposed by the workbench (`__CEL_SERVICES__`). */
const DialogServices = (): any => (globalThis as any).__CEL_SERVICES__;

/** Revives an ext-host `UriComponents` value or path string into a workbench URI. */
const DialogUri = (Value: any): any => {
	if (!Value) return undefined;

	const URI = DialogServices()?.URI;

	try {
		if (typeof Value === "string") {
			if (
				Value.startsWith("file://") &&
				typeof URI?.parse === "function"
			) {
				return URI.parse(Value);
			}

			return typeof URI?.file === "function" ? URI.file(Value) : Value;
		}

		if (typeof Value === "object") {
			if (
				typeof Value.fsPath === "string" &&
				typeof URI?.file === "function"
			) {
				return URI.file(Value.fsPath);
			}

			if (typeof URI?.revive === "function") return URI.revive(Value);

			if (typeof URI?.from === "function") return URI.from(Value);

			if (
				typeof Value.path === "string" &&
				typeof URI?.file === "function"
			) {
				return URI.file(Value.path);
			}
		}
	} catch {
		/* fall back to the raw value */
	}

	return Value;
};

/** Converts a workbench URI (or path string) to a filesystem path string. */
const DialogPath = (Value: any): string | undefined => {
	if (typeof Value === "string") return Value;

	if (Value && typeof Value === "object") {
		if (typeof Value.fsPath === "string") return Value.fsPath;

		if (typeof Value.path === "string") {
			return /^\/[A-Za-z]:/.test(Value.path)
				? Value.path.slice(1)
				: Value.path;
		}
	}

	return undefined;
};

/** Normalizes ext-host `filters` (map or array) and DTO `filterList` to `FileFilter[]`. */
const DialogFilters = (
	Options: any,
): Array<{ name: string; extensions: string[] }> => {
	const Raw =
		Options?.filters ??
		Options?.filterList ??
		Options?.Filters ??
		Options?.FilterList;

	const Out: Array<{ name: string; extensions: string[] }> = [];

	const ExtensionsOf = (Value: any): string[] => {
		const List =
			Value?.extensions ??
			Value?.extensionList ??
			Value?.Extensions ??
			Value?.ExtensionList ??
			Value;

		return Array.isArray(List)
			? List.filter((Each: any) => typeof Each === "string")
			: [];
	};

	if (Array.isArray(Raw)) {
		for (const Entry of Raw) {
			if (!Entry || typeof Entry !== "object") continue;

			const Extensions = ExtensionsOf(Entry);

			if (Extensions.length > 0) {
				Out.push({
					extensions: Extensions,
					name: String(Entry.name ?? Entry.Name ?? "Files"),
				});
			}
		}
	} else if (Raw && typeof Raw === "object") {
		for (const [Name, List] of Object.entries(Raw)) {
			const Extensions = ExtensionsOf(List);

			if (Extensions.length > 0)
				Out.push({ extensions: Extensions, name: Name });
		}
	}

	return Out;
};

/** Normalized dialog fields shared by the workbench and native fallbacks. */
const DialogFields = (Options: any) => {
	const Properties: string[] = Array.isArray(Options?.properties)
		? Options.properties.filter((Each: any) => typeof Each === "string")
		: Array.isArray(Options?.Properties)
			? Options.Properties.filter((Each: any) => typeof Each === "string")
			: [];

	const HasProperty = (Name: string) => Properties.includes(Name);

	const CanSelectMany =
		typeof Options?.canSelectMany === "boolean"
			? Options.canSelectMany
			: typeof Options?.CanSelectMany === "boolean"
				? Options.CanSelectMany
				: HasProperty("multiSelections");

	const CanSelectFolders =
		typeof Options?.canSelectFolders === "boolean"
			? Options.canSelectFolders
			: typeof Options?.CanSelectFolders === "boolean"
				? Options.CanSelectFolders
				: HasProperty("openDirectory");

	const CanSelectFiles =
		typeof Options?.canSelectFiles === "boolean"
			? Options.canSelectFiles
			: typeof Options?.CanSelectFiles === "boolean"
				? Options.CanSelectFiles
				: HasProperty("openDirectory")
					? false
					: true;

	const DefaultUri = Options?.defaultUri ?? Options?.DefaultUri;

	const DefaultPath = Options?.defaultPath ?? Options?.DefaultPath;

	return {
		CanSelectFiles,

		CanSelectFolders,

		CanSelectMany,

		DefaultPath:
			DialogPath(DefaultUri) ??
			(typeof DefaultPath === "string" && DefaultPath.length > 0
				? DefaultPath
				: undefined),

		DefaultUri,

		Filters: DialogFilters(Options),

		OpenLabel: Options?.openLabel ?? Options?.OpenLabel,

		SaveLabel: Options?.saveLabel ?? Options?.SaveLabel,

		Title: Options?.title ?? Options?.Title,
	};
};

/** Calls the workbench `IFileDialogService.showOpenDialog`; `undefined` when unavailable. */
const WorkbenchOpenDialog = async (
	Options: any,
): Promise<string[] | undefined> => {
	const FileDialog =
		DialogServices()?.FileDialog ?? DialogServices()?.FileDialogService;

	if (!FileDialog || typeof FileDialog.showOpenDialog !== "function") {
		return undefined;
	}

	const Fields = DialogFields(Options);

	const Request: Record<string, unknown> = {
		canSelectFiles: Fields.CanSelectFiles,

		canSelectFolders: Fields.CanSelectFolders,

		canSelectMany: Fields.CanSelectMany,
	};

	if (typeof Fields.Title === "string" && Fields.Title.length > 0) {
		Request["title"] = Fields.Title;
	}

	if (Fields.Filters.length > 0) Request["filters"] = Fields.Filters;

	const DefaultUri = Fields.DefaultUri
		? DialogUri(Fields.DefaultUri)
		: Fields.DefaultPath
			? DialogUri(Fields.DefaultPath)
			: undefined;

	if (DefaultUri) Request["defaultUri"] = DefaultUri;

	if (typeof Fields.OpenLabel === "string" && Fields.OpenLabel.length > 0) {
		Request["openLabel"] = Fields.OpenLabel;
	}

	const Result = await FileDialog.showOpenDialog(Request);

	if (!Array.isArray(Result)) return [];

	return Result.map((Uri: any) => DialogPath(Uri)).filter(
		(Path: any): Path is string => typeof Path === "string",
	);
};

/** Calls the workbench `IFileDialogService.showSaveDialog`; `undefined` when unavailable. */
const WorkbenchSaveDialog = async (
	Options: any,
): Promise<string | null | undefined> => {
	const FileDialog =
		DialogServices()?.FileDialog ?? DialogServices()?.FileDialogService;

	if (!FileDialog || typeof FileDialog.showSaveDialog !== "function") {
		return undefined;
	}

	const Fields = DialogFields(Options);

	const Request: Record<string, unknown> = {};

	if (typeof Fields.Title === "string" && Fields.Title.length > 0) {
		Request["title"] = Fields.Title;
	}

	if (Fields.Filters.length > 0) Request["filters"] = Fields.Filters;

	const DefaultUri = Fields.DefaultUri
		? DialogUri(Fields.DefaultUri)
		: Fields.DefaultPath
			? DialogUri(Fields.DefaultPath)
			: undefined;

	if (DefaultUri) Request["defaultUri"] = DefaultUri;

	if (typeof Fields.SaveLabel === "string" && Fields.SaveLabel.length > 0) {
		Request["saveLabel"] = Fields.SaveLabel;
	}

	return DialogPath(await FileDialog.showSaveDialog(Request)) ?? null;
};

/** Native fallback for the open dialog (`dialog:showOpenDialog`). */
const NativeOpenDialog = async (Options: any): Promise<string[]> => {
	const Fields = DialogFields(Options);

	const Properties: string[] = [];

	if (Fields.CanSelectFolders) Properties.push("openDirectory");

	if (Fields.CanSelectMany) Properties.push("multiSelections");

	const NativeOptions: Record<string, unknown> = {
		filters: Fields.Filters,

		properties: Properties,
	};

	if (typeof Fields.Title === "string" && Fields.Title.length > 0) {
		NativeOptions["title"] = Fields.Title;
	}

	if (Fields.DefaultPath) NativeOptions["defaultPath"] = Fields.DefaultPath;

	const Paths = await InvokeMountain<unknown>(
		"dialog:showOpenDialog",

		[NativeOptions],
	);

	return Array.isArray(Paths)
		? Paths.filter((Each): Each is string => typeof Each === "string")
		: [];
};

/** Native fallback for the save dialog (`dialog:showSaveDialog`). */
const NativeSaveDialog = async (Options: any): Promise<string | null> => {
	const Fields = DialogFields(Options);

	const NativeOptions: Record<string, unknown> = {
		filters: Fields.Filters,
	};

	if (typeof Fields.Title === "string" && Fields.Title.length > 0) {
		NativeOptions["title"] = Fields.Title;
	}

	if (Fields.DefaultPath) NativeOptions["defaultPath"] = Fields.DefaultPath;

	const Path = await InvokeMountain<unknown>(
		"dialog:showSaveDialog",

		[NativeOptions],
	);

	return typeof Path === "string" ? Path : null;
};

/**
 * Relay a dialog request and answer it: the workbench `IFileDialogService`
 * receives the mapped options first, with Mountain's native dialog as fallback.
 */
const DialogOpenHandler: Handler = (Payload: any): void => {
	Relay("cel:dialog:open", Payload);

	const RequestID = DialogRequestID(Payload);

	if (!RequestID) return;

	const Options = DialogOptions(Payload);

	void (async () => {
		try {
			const Workbench = await WorkbenchOpenDialog(Options);

			if (Workbench !== undefined) {
				ResolveDialogRequest(RequestID, Workbench);

				return;
			}
		} catch (Error) {
			ToMountain(
				"sky-bridge",

				"[SkyBridge] dialog/open workbench failed",

				Error,
			);
		}

		try {
			ResolveDialogRequest(RequestID, await NativeOpenDialog(Options));
		} catch (Error) {
			ToMountain("sky-bridge", "[SkyBridge] dialog/open failed", Error);

			ResolveDialogRequest(RequestID, []);
		}
	})();
};

/**
 * Relay a save-dialog request and answer it: the workbench
 * `IFileDialogService.showSaveDialog` receives the mapped options first, with
 * Mountain's native dialog as fallback.
 */
const DialogSaveHandler: Handler = (Payload: any): void => {
	Relay("cel:dialog:save", Payload);

	const RequestID = DialogRequestID(Payload);

	if (!RequestID) return;

	const Options = DialogOptions(Payload);

	void (async () => {
		try {
			const Workbench = await WorkbenchSaveDialog(Options);

			if (Workbench !== undefined) {
				ResolveDialogRequest(RequestID, Workbench);

				return;
			}
		} catch (Error) {
			ToMountain(
				"sky-bridge",

				"[SkyBridge] dialog/save workbench failed",

				Error,
			);
		}

		try {
			ResolveDialogRequest(RequestID, await NativeSaveDialog(Options));
		} catch (Error) {
			ToMountain("sky-bridge", "[SkyBridge] dialog/save failed", Error);

			ResolveDialogRequest(RequestID, null);
		}
	})();
};

/** Channel-to-handler table for the simple relays. */
const Relays: Array<readonly [string, Handler]> = [
	[SkyEvent.NotificationShow, NotificationShowHandler],

	[SkyEvent.DialogOpen, DialogOpenHandler],

	[SkyEvent.DialogSave, DialogSaveHandler],

	[SkyEvent.LifecycleWillShutdown, SimpleRelay("cel:lifecycle:willShutdown")],

	[SkyEvent.LifecyclePhaseChanged, PhaseRelay],

	// `sky://languages/setDocumentLanguage` - Cocoon called
	// `vscode.languages.setTextDocumentLanguage(doc, lang)`. Relay as a
	// CustomEvent for any subscriber AND swap the live Monaco model's
	// language directly so highlighting / tokenisation switch in place
	// without re-opening the file.
	[
		SkyEvent.LanguagesSetDocumentLanguage,

		(Payload: any): void => {
			Relay("cel:languages:setDocumentLanguage", Payload);

			try {
				const Services = (globalThis as any).__CEL_SERVICES__;

				const Monaco =
					(globalThis as any).monaco ?? (window as any).monaco;

				const URI = String(Payload?.uri ?? "");

				const Language = String(
					Payload?.languageId ?? Payload?.language ?? "",
				);

				if (!URI || !Language) return;

				const ParsedURI =
					Services?.URI && typeof Services.URI.parse === "function"
						? Services.URI.parse(URI)
						: null;

				const Model = (() => {
					try {
						if (
							ParsedURI &&
							typeof Services?.Models?.getModel === "function"
						)
							return Services.Models.getModel(ParsedURI);

						if (Monaco?.editor?.getModel && ParsedURI)
							return Monaco.editor.getModel(ParsedURI);
					} catch {}

					return null;
				})();

				if (Model && Monaco?.editor?.setModelLanguage) {
					Monaco.editor.setModelLanguage(Model, Language);
				}
			} catch {
				/* swallow - Monaco / model may not be ready */
			}
		},
	],

	// `sky://tree-view/reveal` - extension called `treeView.reveal(element)`.
	// Opens and focuses the specified tree view panel in the workbench.
	[
		SkyEvent.TreeViewReveal,

		(Payload: any): void => {
			if (!Payload?.viewId) return;

			Relay("cel:tree-view:reveal", Payload);
		},
	],

	// `sky://language/configure` - Cocoon called `vscode.languages.setLanguageConfiguration`.
	// Relay as DOM event AND directly call Monaco's API so bracket-matching,
	// auto-indent, and comment-toggling work for the configured language.
	[
		SkyEvent.LanguageConfigure,

		(Payload: any): void => {
			Relay("cel:language:configure", Payload);

			try {
				const MonacoGlobal =
					(globalThis as any).monaco ?? (window as any).monaco;

				const LanguageID: string =
					Payload?.language ?? Payload?.languageId ?? "";

				const Config = Payload?.configuration ?? Payload;

				if (MonacoGlobal?.languages && LanguageID && Config) {
					MonacoGlobal.languages.setLanguageConfiguration(
						LanguageID,

						Config,
					);
				}
			} catch {
				/* Monaco may not be available yet */
			}
		},
	],
];

/**
 * Register every simple relay channel.
 */
export default async (Dependencies: {
	Register: (Channel: string, Handler: Handler) => Promise<void>;
}): Promise<void> => {
	const { Register } = Dependencies;

	for (const [Channel, Handle] of Relays) {
		await Register(Channel, Handle);
	}
};
