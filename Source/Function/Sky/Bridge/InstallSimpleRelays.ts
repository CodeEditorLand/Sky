import RecordDiagnostic, {
import { CelServiceKey, ReadCelServiceValue } from "../../../../../../Services.Registry.js";
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { SkyDialogsAdapter } from "../../../Generated/Bridge/SkyBridgeAdapters/Dialogs.js";

/**
 * # Sky/Source/Function/Sky/Bridge/InstallSimpleRelays.ts: one-line DOM relays for the long tail of Mountain → Sky channels
 *
 * @module Sky/Bridge/InstallSimpleRelays
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: registers every channel in `Relays` and awaits each `Register` call.
 * - `MUST` re-dispatch each payload as a `cel:*` DOM `CustomEvent`; lifecycle phase changes are normalised to `{ phase: <number> }`.
 * - `NotificationShow` relays `cel:notification:show` and then delegates to the shared `Notification.ts` `DispatchNotificationShow`: `__CEL_SERVICES__.Notification.notify` with a numeric severity and normalized source, a modal payload rendered through `__CEL_SERVICES__.Dialog.prompt` with `options.detail` instead, and the shared DOM toast fallback when the workbench service is unavailable. A blank/missing message uses the detail as the body, else the generated-product fallback `<ProductNameLong> needs your attention.`; the detail is only attached as the secondary text when a non-empty message exists, so it is never shown twice. `LanguagesSetDocumentLanguage` calls `Monaco.editor.setModelLanguage`; `LanguageConfigure` calls `Monaco.languages.setLanguageConfiguration`.
 * - `DialogOpen` / `DialogSave` answer Mountain's `{ nonce, args }` (WindowUI) and `{ RequestIdentifier, Payload: { args } }` (UserInterfaceProvider) UI requests. They map the dialog options (`title`, `defaultUri`/`defaultPath`, `filters` map/array or `filterList`, `canSelectFiles`/`canSelectFolders`/`canSelectMany` or Electron `properties`, `openLabel`/`saveLabel`) onto the workbench `__CEL_SERVICES__.FileDialog.showOpenDialog` / `showSaveDialog` (or `FileDialogService`) and resolve the pending request with the chosen path array (or `[]`) and path string (or `null`). Under the generated `SkyDialogsAdapter.NativeExtensionHostOwns()` guard a stamped `extHost` dialog is a duplicate of the stock `$showOpenDialog`/`$showSaveDialog` and is dropped without fabricating `[]`/`null`; the stock renderer owns the real user selection and settles the request. When the workbench service is unavailable or throws, they invoke `dialog:showOpenDialog` / `dialog:showSaveDialog` through `MountainIPCInvoke` with the normalized options; a failed invoke reports through `RecordDiagnostic` and still resolves the request so the caller never hangs.
 * - `TreeViewReveal` only relays `cel:tree-view:reveal`; `Bridge.ts` owns the `sky://tree-view/reveal` registration and opens the view, and `InstallTreeView` reveals the item from the DOM event.
 * - `NotificationProgressBegin`, `NotificationProgressUpdate` and `NotificationProgressEnd` are intentionally absent: `InstallProgressTerminalWorkSpace` owns those channels and routes them into the workbench progress handlers.
 * - `StatusBarSetMessage` is intentionally absent: `InstallStatusbar` owns it so the message renders through the workbench status bar and its auto-hide timer.
 * - `QuickPickShow` and `InputBoxShow` are intentionally absent: `InstallUIRequests` owns those channels so the workbench `QuickInput` service opens and `ResolveUIRequest` answers Mountain.
 * - `MUST NOT` throw when `__CEL_SERVICES__`, `monaco` or a workbench service is missing (mechanism: `try`/`catch`).
 *
 * ## Limits
 *
 * - Does not resolve notification actions back to Mountain/Cocoon (round-trip action choices travel on `sky://ui/show-message-request`); a passive `sky://notification/show` action renders as a workbench primary button whose click re-dispatches `cel:notification:action`. Progress cancellation is not resolved here.
 * - Does not guarantee that a DOM listener exists for any `cel:*` event.
 * - The native dialog fallback depends on a Tauri invoke; a missing bridge reports through `RecordDiagnostic` and resolves the pending request with `[]`/`null` so the caller is never left waiting. The workbench `IFileDialogService` path converts URI results to filesystem paths, so non-file (remote) URIs degrade to their `path` text.
 * - `openLabel`/`saveLabel` reach the workbench `IFileDialogService` (which maps them to Electron `buttonLabel`), but Mountain's native dialog handlers ignore `buttonLabel` because `tauri-plugin-dialog` has no button-label API; the platform default button text remains.
 *
 * Because: each channel is a thin relay with no routing logic; splitting them into separate modules would multiply trivial files.
 */
import { Invoke, InvokeMountain } from "../../Polyfill/Tauri.js";

import { DispatchNotificationShow } from "./Notification.js";

import { Relay, SimpleRelay, type Handler } from "./Relay.js";

import { DescriptorChannel } from "./SurfaceDescriptorBridge.js";

import { CelServiceKey, ReadCelService } from "./Services.Registry.js";

import { ShouldYieldToStockRenderer } from "./StockEffect.js";

// Stock renderer `MainThreadDiaglogsShape` already opens the workbench file
// dialog for the raw ext-host `$showOpenDialog` / `$showSaveDialog` frames
// when native RPC is active. UserInterfaceProvider round trips arrive wrapped
// as `{ RequestIdentifier, Payload }`; the WindowUI nonce shape
// (`{ nonce, args }`) and bare Wind IPC payloads keep the Sky workbench/native
// dialog path. Under native RPC the wrapped ext-host copy only answers its
// pending Mountain request so the duplicate round trip settles promptly. The
// yield decision comes from the generated `SkyDialogsAdapter` ownership policy.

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

/** Relay a notification and drive the live workbench toast when possible. */
const NotificationShowHandler: Handler = (Payload: any): void => {
	Relay("cel:notification:show", Payload);

	// Drive the live workbench toast directly so extensions that call
	// `vscode.window.showInformationMessage(...)` without action buttons
	// actually surface a notification - the prior CustomEvent-only relay
	// reached no UI surface in production.
	DispatchNotificationShow(Payload);
};

/** Resolve one pending Mountain UI request (`ResolveUIRequest` Tauri command). */
const ResolveDialogRequest = (RequestID: string, Result: unknown): void => {
	if (!RequestID) return;

	try {
		void Invoke("ResolveUIRequest", { RequestID, Result }).catch(
			(Error) => {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					`[SkyBridge] dialog resolve failed id=${RequestID}`,

					{
						Detail:
							Error instanceof Error
								? Error.message
								: String(Error),
						Source: "InstallSimpleRelays.ts:84",
						Tag: "sky-bridge",
					},
				);
			},
		);
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[SkyBridge] dialog resolve failed id=${RequestID}`,

			{
				Detail: Error instanceof Error ? Error.message : String(Error),
				Source: "InstallSimpleRelays.ts:94",
				Tag: "sky-bridge",
			},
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

/** Revives an ext-host `URIComponents` value or path string into a workbench URI. */
const DialogURI = (Value: any): any => {
	if (!Value) return undefined;

	const URI = ReadCelServiceValue<any>(CelServiceKey.URI);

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

	const DefaultURI = Options?.defaultUri ?? Options?.DefaultURI;

	const DefaultPath = Options?.defaultPath ?? Options?.DefaultPath;

	return {
		CanSelectFiles,

		CanSelectFolders,

		CanSelectMany,

		DefaultPath:
			DialogPath(DefaultURI) ??
			(typeof DefaultPath === "string" && DefaultPath.length > 0
				? DefaultPath
				: undefined),

		DefaultURI,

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
		ReadCelServiceValue<any>(CelServiceKey.FileDialog) ??
		ReadCelServiceValue<any>(CelServiceKey.FileDialogService);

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

	const DefaultURI = Fields.DefaultURI
		? DialogURI(Fields.DefaultURI)
		: Fields.DefaultPath
			? DialogURI(Fields.DefaultPath)
			: undefined;

	if (DefaultURI) Request["defaultUri"] = DefaultURI;

	if (typeof Fields.OpenLabel === "string" && Fields.OpenLabel.length > 0) {
		Request["openLabel"] = Fields.OpenLabel;
	}

	const Result = await FileDialog.showOpenDialog(Request);

	if (!Array.isArray(Result)) return [];

	return Result.map((URI: any) => DialogPath(URI)).filter(
		(Path: any): Path is string => typeof Path === "string",
	);
};

/** Calls the workbench `IFileDialogService.showSaveDialog`; `undefined` when unavailable. */
const WorkbenchSaveDialog = async (
	Options: any,
): Promise<string | null | undefined> => {
	const FileDialog =
		ReadCelServiceValue<any>(CelServiceKey.FileDialog) ??
		ReadCelServiceValue<any>(CelServiceKey.FileDialogService);

	if (!FileDialog || typeof FileDialog.showSaveDialog !== "function") {
		return undefined;
	}

	const Fields = DialogFields(Options);

	const Request: Record<string, unknown> = {};

	if (typeof Fields.Title === "string" && Fields.Title.length > 0) {
		Request["title"] = Fields.Title;
	}

	if (Fields.Filters.length > 0) Request["filters"] = Fields.Filters;

	const DefaultURI = Fields.DefaultURI
		? DialogURI(Fields.DefaultURI)
		: Fields.DefaultPath
			? DialogURI(Fields.DefaultPath)
			: undefined;

	if (DefaultURI) Request["defaultUri"] = DefaultURI;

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

	// Typed provenance: an ext-host dialog is the duplicate round trip of the
	// raw `$showOpenDialog` the stock renderer already opened over the native
	// relay. Drop it without fabricating `[]`: the stock renderer owns the real
	// user selection and settles the request. Wind / Mountain frames run here;
	// unstamped legacy frames keep the shape fallback.
	if (
		ShouldYieldToStockRenderer(
			Payload,

			SkyDialogsAdapter.EffectPolicy,

			SkyDialogsAdapter.NativeExtensionHostOwns(),
		)
	) {
		return;
	}

	const Options = DialogOptions(Payload);

	void (async () => {
		try {
			const Workbench = await WorkbenchOpenDialog(Options);

			if (Workbench !== undefined) {
				ResolveDialogRequest(RequestID, Workbench);

				return;
			}
		} catch (Error) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				"[SkyBridge] dialog/open workbench failed",

				{
					Detail:
						Error instanceof Error ? Error.message : String(Error),
					Source: "InstallSimpleRelays.ts:562",
					Tag: "sky-bridge",
				},
			);
		}

		try {
			ResolveDialogRequest(RequestID, await NativeOpenDialog(Options));
		} catch (Error) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				"[SkyBridge] dialog/open failed",

				{
					Detail:
						Error instanceof Error ? Error.message : String(Error),
					Source: "InstallSimpleRelays.ts:574",
					Tag: "sky-bridge",
				},
			);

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

	// Ext-host duplicate of the stock `$showSaveDialog`: drop without
	// fabricating `null`; the stock renderer owns the real user selection.
	if (
		ShouldYieldToStockRenderer(
			Payload,

			SkyDialogsAdapter.EffectPolicy,

			SkyDialogsAdapter.NativeExtensionHostOwns(),
		)
	) {
		return;
	}

	const Options = DialogOptions(Payload);

	void (async () => {
		try {
			const Workbench = await WorkbenchSaveDialog(Options);

			if (Workbench !== undefined) {
				ResolveDialogRequest(RequestID, Workbench);

				return;
			}
		} catch (Error) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				"[SkyBridge] dialog/save workbench failed",

				{
					Detail:
						Error instanceof Error ? Error.message : String(Error),
					Source: "InstallSimpleRelays.ts:617",
					Tag: "sky-bridge",
				},
			);
		}

		try {
			ResolveDialogRequest(RequestID, await NativeSaveDialog(Options));
		} catch (Error) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				"[SkyBridge] dialog/save failed",

				{
					Detail:
						Error instanceof Error ? Error.message : String(Error),
					Source: "InstallSimpleRelays.ts:629",
					Tag: "sky-bridge",
				},
			);

			ResolveDialogRequest(RequestID, null);
		}
	})();
};

/** Channel-to-handler table for the simple relays. */
const Relays: Array<readonly [string, Handler]> = [
	[DescriptorChannel("sky://notification/show"), NotificationShowHandler],

	[DescriptorChannel("sky://dialog/open"), DialogOpenHandler],

	[DescriptorChannel("sky://dialog/save"), DialogSaveHandler],

	[DescriptorChannel("sky://lifecycle/willShutdown"), SimpleRelay("cel:lifecycle:willShutdown")],

	[DescriptorChannel("sky://lifecycle/phaseChanged"), PhaseRelay],

	// `sky://languages/setDocumentLanguage` - Cocoon called
	// `vscode.languages.setTextDocumentLanguage(doc, lang)`. Relay as a
	// CustomEvent for any subscriber AND swap the live Monaco model's
	// language directly so highlighting / tokenisation switch in place
	// without re-opening the file.
	[
		DescriptorChannel("sky://languages/setDocumentLanguage"),

		(Payload: any): void => {
			Relay("cel:languages:setDocumentLanguage", Payload);

			try {
				const Monaco =
					(globalThis as any).monaco ?? (window as any).monaco;

				const URI = String(Payload?.uri ?? "");

				const Language = String(
					Payload?.languageId ?? Payload?.language ?? "",
				);

				if (!URI || !Language) return;

				const ParsedURI =
					ReadCelServiceValue<any>(CelServiceKey.URI) &&
					typeof ReadCelServiceValue<any>(CelServiceKey.URI).parse ===
						"function"
						? ReadCelServiceValue<any>(CelServiceKey.URI).parse(URI)
						: null;

				const Model = (() => {
					try {
						if (
							ParsedURI &&
							typeof ReadCelServiceValue<any>(CelServiceKey.Models)
								?.getModel === "function"
						)
							return ReadCelServiceValue<any>(CelServiceKey.Models).getModel(ParsedURI);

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
		DescriptorChannel("sky://tree-view/reveal"),

		(Payload: any): void => {
			if (!Payload?.viewId) return;

			Relay("cel:tree-view:reveal", Payload);
		},
	],

	// `sky://language/configure` - Cocoon called `vscode.languages.setLanguageConfiguration`.
	// Relay as DOM event AND directly call Monaco's API so bracket-matching,
	// auto-indent, and comment-toggling work for the configured language.
	[
		DescriptorChannel("sky://language/configure"),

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
