/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView.ts: bridges webview panel, view and custom-editor channels to the workbench webview services.
 *
 * @module Bridge/InstallWebView
 *
 * ## Contract
 *
 * - Registers handlers for `WebviewCreate`, `WebviewSetHTML`, `WebviewSetTitle`, `WebviewSetIconPath`, `WebviewUpdateView`, `WebviewSetOptions`, `WebviewPostMessage`, `WebviewMessage`, `WebviewRegisterView`, `WebviewUnregisterView`, `WebviewReveal`, `WebviewDispose`, `WebviewRegisterCustomEditor` and `WebviewUnregisterCustomEditor`.
 * - `WebviewCreate` reads `{ handle, viewType, title, options, iconPath, viewColumn, preserveFocus }` or positional `args` and, unless stock `MainThreadWebviewPanels` owns the native extension-host flow, tries `__CEL_SERVICES__.WebviewPanels.openWebview` with origin `webview-panel-${ViewType}`, the payload icon as its fourth argument and `{ group, preserveFocus }` from the payload's 0-based `viewColumn` (`-2` = beside) and `preserveFocus` as its fifth argument, stores `{ input, webview }` in `__CEL_WEBVIEW_VIEWS_BY_HANDLE__`, wires `onMessage` → `cocoon:notify` `webview.message` with the serialized message and base64 `buffers`, `onWillDispose` → `webview.dispose`, active-editor changes → `webview.viewState`, and replays pending HTML; when `openWebview` is unavailable or throws the create descriptor stays pending keyed by handle (no fake webview is parked) and a later set-html/reveal retries materialisation.
 * - `WebviewSetHTML` relays `cel:webview:set-html`, caches HTML by viewId and handle in `__CEL_WEBVIEW_PENDING_HTML__`/`__CEL_WEBVIEW_PENDING_HTML_BY_HANDLE__`, and applies it through `ApplyHTMLToWebView` to a parked view; the first set-html logs a snapshot to `RecordDiagnostic` and `__CEL_LAST_SET_HTML_INFO__`.
 * - `WebviewSetTitle` calls `WebviewInput.setWebviewTitle` when the parked entry has an input, else `webview.setTitle`; `WebviewSetIconPath` revives `{light,dark}` URIs and assigns `WebviewInput.iconPath`; `WebviewUpdateView` resolves the parked view by viewId or handle and applies `title`/`description`/`badge`; `WebviewSetOptions` applies `contentOptions` to the parked overlay webview.
 * - `WebviewPostMessage` and `WebviewMessage` resolve the target by viewId or handle, decode base64 `buffers` into ArrayBuffers, revive `$$vscode_array_buffer_reference$$` placeholders (the ext-host `serializeWebviewMessage` shape), and post the message with its transfer list into the workbench overlay webview; a JSON-string message without buffers keeps the plain `JSON.parse` fast path. `WebviewMessage` also dispatches the `cel:webview:message` DOM mirror for the legacy `{ method, panelID, params }` shape (this installer is the sole owner of the channel).
 * - `WebviewRegisterView` normalises `[handle, viewId]` and `[extensionData, viewType, options]`, registers a resolver with `__CEL_SERVICES__.WebviewViews.register(ViewID, { resolve })`, stores the resolver disposable keyed by viewId, parks the resolved `WebviewView` by viewId and handle, replays pending HTML, subscribes to the workbench `onMessage` event (falling back to `onDidReceiveMessage`) and forwards message/viewState/dispose notifications to Cocoon with base64 `buffers`, and sends `cocoon:request` `webview.resolveView` with a 10 s timeout that always resolves; `WebviewUnregisterView` disposes that resolver.
 * - `WebviewRegisterCustomEditor` registers capabilities with `CustomEditor.registerCustomEditorCapabilities`, registers a `WebviewPanels.registerResolver` reviver for the view type (excluded from the serializer reviver), and, when a selector and priority exist, registers glob patterns with `EditorResolver.registerEditor` using `priority.option` and a `createEditorInput` that throws to defer to the built-in factory; under native extension-host RPC stock `MainThreadCustomEditors` owns `$registerCustomEditorProvider`, so the handler relays the DOM mirror and returns before any registration. The reviver calls Mountain's `webview.customEditor.create` and `webview.customEditor.resolve` effects through `DispatchFrontendCommand` (so `CustomEditorProvider` state and the provider registry stay in sync), parks the resolved `{ input, webview }` by handle, forwards message/dispose/viewState to Cocoon, and on dispose calls `webview.customEditor.dispose`. When the provider advertises `capabilities.supportsOutline` (custom editors) the reviver installs a workbench-compatible `CustomEditorOutline` on `WebviewInput.outline` and resolves it through Mountain's `webview.customEditor.resolveOutline` effect; when it advertises `capabilities.supportsNavigation` (custom text editors) the reviver awaits Mountain's `webview.customEditor.resolveNavigation` effect, installs a workbench-compatible `ICustomTextEditorNavigation` on `WebviewInput.navigation` (selection, reveal range, view-state capture/restore) and releases/disposes the ext-host controller on dispose through `webview.customEditor.*` effects. Mountain's outline/selection snapshots on `sky://editor/apply-text-edits` (mirrored to `cel:editor:applyEdits`) update the installed surfaces through `ApplyCustomEditorSurfaceSnapshot`.
 * - The custom-editor reviver also registers a lightweight `ICustomEditorModel` in `ICustomEditorService.models` before resolving: its `saveCustomEditor` / `saveCustomEditorAs` / `revert` call Mountain's `webview.customEditor.save` / `.saveAs` / `.revert` effects, edits observed on the `cel:editor:applyEdits` DOM mirror push undo/redo elements (`webview.customEditor.undo` / `.redo` / `.disposeEdits`) so the workbench's save, revert, undo and redo commands reach the extension host while the dirty state reflects Mountain's `Edited`/`Saved`/`Reverted`/`Undone`/`Redone` phases. The model also registers as a workbench `IWorkingCopy` with `__CEL_SERVICES__.WorkingCopy` (`IWorkingCopyService`) when exposed, so the stock `WorkingCopyBackupTracker` owns backup scheduling/shutdown flush and `IWorkingCopyBackupService` persists `CustomDocumentBackupData` meta; its `backup(token)` calls Mountain's `webview.customEditor.backup` effect, records the returned id as `backupId`, and reports `canHotExit` once a backup succeeded, so the workbench's editor serializer persists the id and `webview.customEditor.create` passes it back to `$createCustomDocument` on hot-exit restore. Without `WorkingCopy` the model-side scheduler remains the single fallback scheduler.
 * - `sky://webview/registerSerializer` registers a `WebviewPanels.registerResolver` reviver for the view type: on restore it mints a panel handle, parks `{ input, webview }` in `__CEL_WEBVIEW_VIEWS_BY_HANDLE__`, forwards message/dispose notifications to Cocoon (message buffers base64-encoded), and sends `cocoon:request` `webview.deserialize` with `{ handle, viewType, initData, position }`, where `initData.state` is the parsed `Webview.state` saved by the webview; `sky://webview/unregisterSerializer` disposes the reviver.
 * - `WebviewReveal` reveals panels through `WebviewPanels.revealWebview` (or `Editor.openEditor`) in the group selected by the payload's 0-based `viewColumn` (`-2` = beside) with `preserveFocus`, and views through `show`/`Views.openView`; `WebviewDispose` disposes the parked panel input before dropping the registry entries.
 * - `MUST` resolve panel/view handles from the payload or positional `args` so Cocoon and Mountain payload shapes both work.
 *
 * ## Limits
 *
 * - `WebviewCreate` never parks a fake webview: when `openWebview` is unavailable or throws, the create descriptor stays pending keyed by handle (`__CEL_WEBVIEW_PENDING_CREATES__`), a structured `RecordDiagnostic` reports the reason, and a later set-html or reveal retries materialisation and replays the cached HTML (`__CEL_WEBVIEW_PENDING_HTML__`/`__CEL_WEBVIEW_PENDING_HTML_BY_HANDLE__`) once the workbench service is available. Under native extension-host RPC stock `MainThreadWebviewPanels` owns `$createWebviewPanel`, so the handler returns before parking anything.
 * - The serializer reviver restores panels only when `__CEL_SERVICES__.WebviewPanels.registerResolver` is exposed; the panel title/options come from the revived `WebviewInput` and the ext host still needs a registered serializer for the view type.
 * - Binary payloads encode and decode through Common's `EncodeBytesBase64`/`BufferBytes` codec, which uses Node `Buffer`/`btoa`/`atob` when present and a built-in pure-JS RFC 4648 codec otherwise, so binary buffers are never dropped for lack of an ambient codec. Webview→ext messages are serialized on the Sky side with the same `$$vscode_array_buffer_reference$$` placeholders the ext host produces, so Cocoon's `$onMessage` receives a JSON string plus real `VSBuffer` entries.
 * - `WebviewUnregisterCustomEditor` disposes every registered capability when the payload carries no view type.
 * - The reverse RPC `cocoon:request webview.resolveView` depends on a Cocoon-side handler; without it the resolver still resolves after its 10 s timeout and a later set-html repaints the view.
 * - The custom-editor model is a lightweight Sky-side working copy, not vanilla's `MainThreadCustomEditorModel`: it mirrors edit ids and dirty/save state from Mountain's `sky://editor/apply-text-edits` metadata, registers as an `IWorkingCopy` when `__CEL_SERVICES__.WorkingCopy` is exposed so the stock `WorkingCopyBackupTracker` schedules backups and persists `CustomDocumentBackupData` meta, and otherwise schedules them itself (single-flight, re-run once after an edit that arrived in flight); both paths call Mountain's `webview.customEditor.backup` effect, reports the returned id as `backupId` and `canHotExit` once a backup succeeded, and treats a document restored from a `backupId` as dirty until saved or reverted. Untitled save-as depends on the workbench's own dialog before `saveCustomEditorAs` is called. When `ICustomEditorService.models` or `IUndoRedoService` is not exposed, the model/undo wiring is skipped and the corresponding workbench command has no target; the ext-host relays still carry no document text, so the `edits` array in `sky://editor/apply-text-edits` stays empty for custom editors and the extension updates its webview content over the webview channels.
 * - For custom editors, `webview.message`, `webview.viewState` and `webview.dispose` still travel through `cocoon:notify` directly (Mountain's custom-editor mirror does not track per-message traffic); create/resolve/dispose-document/save/save-as/undo/redo/revert/dispose-edits and every outline/navigation operation go through Mountain's `webview.customEditor.*` effects.
 * - Custom-editor navigation/outline is duck-typed on the workbench `CustomEditorInput` (`input.outline` / `input.navigation`) because the workbench `CustomEditorOutline` and `ICustomTextEditorNavigation` classes are not exposed in `__CEL_SERVICES__`; the installed shapes are structurally compatible with `customEditorOutline.ts` and `customTextEditorNavigation.ts` (the workbench reads properties/events and never `instanceof`). Resolution and every follow-up (reveal symbol/range, capture/restore/release view state, dispose navigation) go through the mapped `webview.customEditor.*` Mountain effects, which proxy the ext-host reverse routes and record Mountain's navigation state; the reviver calls `resolveOutline` only for providers advertising `capabilities.supportsOutline` and `resolveNavigation` only for `capabilities.supportsNavigation`. `revealRange` checks the caller's `CancellationToken` before and after the effect call but cannot forward cancellation over the Tauri invoke boundary (the effect proxy times out after 30 s; Cocoon's reverse route uses its per-request cancellation stub). `ICustomTextEditorNavigation.model` is not exposed because the custom text editor's text lives in the extension's webview, not a workbench text model. `input.outline`/`input.navigation` are plain properties on the workbench input, so a workbench build that freezes the input silently drops the install.
 * - Most handler failures are swallowed; diagnostic output goes through `RecordDiagnostic`.
 */

import { GlobalProviderRegistrationBroker } from "@codeeditorland/common/Generated/ProviderRegistration/ProviderRegistration.js";

import { DecodeBoundaryJSON } from "@codeeditorland/common/Target/Function/Boundary.js";

import BufferBytes from "@codeeditorland/common/Target/Function/BufferBytes.js";

import {
	ScheduleTimeout,
	SystemClock,
	type Timer,
} from "@codeeditorland/common/Target/Function/Clock.js";

import EncodeBytesBase64 from "@codeeditorland/common/Target/Function/EncodeBytesBase64.js";

import { MintRequestID } from "@codeeditorland/common/Target/Function/Identity.js";

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { SkyWebViewAdapter } from "../../../Generated/Bridge/SkyBridgeAdapters/WebView.js";

import { HostInvoke } from "../../Polyfill/Host.js";

import { Relay } from "./Relay.js";

import { CelServiceKey, ReadCelService } from "./Services.Registry.js";

// ---- Webview binary message codec ----
//
// The vanilla ext host serializes ArrayBuffer/typed-array payloads as
// `$$vscode_array_buffer_reference$$` placeholders plus a trailing list of
// buffers (`ExtHostWebview.postMessage`). Across Land's JSON/Tauri hops those
// buffers travel as base64 strings: Mountain forwards the ext-host `buffers`
// array on `sky://webview/post-message`, and Sky revives the references into
// real ArrayBuffers before handing the message to the workbench webview. In
// the other direction the workbench `onMessage` event delivers
// `{ message, transfer }`; Sky serializes the message the same way (placeholder
// objects) and base64-encodes the extracted buffers into `buffers` so
// Cocoon's `ExtHostWebviews.$onMessage(handle, jsonMessage, buffers)` receives
// real `VSBuffer` entries.

/** Numeric `WebviewMessageArrayBufferViewType` values from extHost.protocol. */
const WebviewArrayBufferViewTypes: Record<string, number> = {
	BigInt64Array: 10,

	BigUint64Array: 11,

	Float32Array: 8,

	Float64Array: 9,

	Int16Array: 4,

	Int32Array: 6,

	Int8Array: 1,

	Uint16Array: 5,

	Uint32Array: 7,

	Uint8Array: 2,

	Uint8ClampedArray: 3,
};

/** Normalizes a `buffers`/`transfer`/`arrayBuffers` value to byte arrays. */
function WebviewBufferList(Value: unknown): Uint8Array[] {
	if (Value === null || Value === undefined) return [];

	if (Array.isArray(Value)) {
		if (
			Value.length > 0 &&
			Value.every((Each) => typeof Each === "number")
		) {
			return [Uint8Array.from(Value as number[])];
		}

		const Out: Uint8Array[] = [];

		for (const Each of Value) {
			const Bytes = BufferBytes(Each);

			if (Bytes) Out.push(Bytes);
		}

		return Out;
	}

	if (typeof Value === "object") {
		const Record = Value as Record<string, unknown>;

		if (Record["buffers"] !== undefined) {
			return WebviewBufferList(Record["buffers"]);
		}

		if (Record["transfer"] !== undefined) {
			return WebviewBufferList(Record["transfer"]);
		}

		if (Record["arrayBuffers"] !== undefined) {
			return WebviewBufferList(Record["arrayBuffers"]);
		}
	}

	const Single = BufferBytes(Value);

	return Single ? [Single] : [];
}

/** Copies byte arrays into freshly owned ArrayBuffers. */
function WebviewArrayBuffers(BytesList: Uint8Array[]): ArrayBuffer[] {
	return BytesList.map((Bytes) => {
		const Copy = new Uint8Array(Bytes.byteLength);

		Copy.set(Bytes);

		return Copy.buffer;
	});
}

/** Builds a `JSON.parse` reviver that restores ArrayBuffer/typed-array references. */
function ArrayBufferReviver(
	ArrayBuffers: ArrayBuffer[],
): ((Key: string, Value: any) => any) | undefined {
	if (ArrayBuffers.length === 0) return undefined;

	const BigInt64 = (globalThis as any).BigInt64Array;

	const BigUint64 = (globalThis as any).BigUint64Array;

	return (_Key: string, Value: any) => {
		if (
			Value === null ||
			typeof Value !== "object" ||
			Value["$$vscode_array_buffer_reference$$"] !== true
		) {
			return Value;
		}

		const ArrayBufferValue = ArrayBuffers[Value.index];

		if (!(ArrayBufferValue instanceof ArrayBuffer)) return Value;

		const View = Value.view;

		if (!View || typeof View !== "object") return ArrayBufferValue;

		const Offset =
			typeof View.byteOffset === "number" ? View.byteOffset : 0;

		const Length =
			typeof View.byteLength === "number" ? View.byteLength : 0;

		switch (View.type) {
			case WebviewArrayBufferViewTypes["Int8Array"]:
				return new Int8Array(ArrayBufferValue, Offset, Length / 1);

			case WebviewArrayBufferViewTypes["Uint8Array"]:
				return new Uint8Array(ArrayBufferValue, Offset, Length / 1);

			case WebviewArrayBufferViewTypes["Uint8ClampedArray"]:
				return new Uint8ClampedArray(
					ArrayBufferValue,

					Offset,

					Length / 1,
				);

			case WebviewArrayBufferViewTypes["Int16Array"]:
				return new Int16Array(ArrayBufferValue, Offset, Length / 2);

			case WebviewArrayBufferViewTypes["Uint16Array"]:
				return new Uint16Array(ArrayBufferValue, Offset, Length / 2);

			case WebviewArrayBufferViewTypes["Int32Array"]:
				return new Int32Array(ArrayBufferValue, Offset, Length / 4);

			case WebviewArrayBufferViewTypes["Uint32Array"]:
				return new Uint32Array(ArrayBufferValue, Offset, Length / 4);

			case WebviewArrayBufferViewTypes["Float32Array"]:
				return new Float32Array(ArrayBufferValue, Offset, Length / 4);

			case WebviewArrayBufferViewTypes["Float64Array"]:
				return new Float64Array(ArrayBufferValue, Offset, Length / 8);

			case WebviewArrayBufferViewTypes["BigInt64Array"]:
				return typeof BigInt64 === "function"
					? new BigInt64(ArrayBufferValue, Offset, Length / 8)
					: Value;

			case WebviewArrayBufferViewTypes["BigUint64Array"]:
				return typeof BigUint64 === "function"
					? new BigUint64(ArrayBufferValue, Offset, Length / 8)
					: Value;

			default:
				return ArrayBufferValue;
		}
	};
}

/**
 * Serializes one workbench webview message for the ext host, extracting
 * ArrayBuffer/typed-array payloads into base64 `buffers` and replacing them
 * with `$$vscode_array_buffer_reference$$` placeholders.
 */
function SerializeWebviewMessageForExt(Message: unknown): {
	message: unknown;

	buffers: string[];
} {
	const ArrayBuffers: ArrayBuffer[] = [];

	const AddBuffer = (Buffer: ArrayBuffer): number => {
		let Index = ArrayBuffers.indexOf(Buffer);

		if (Index < 0) {
			Index = ArrayBuffers.length;

			ArrayBuffers.push(Buffer);
		}

		return Index;
	};

	try {
		const JSONText = JSON.stringify(
			Message,

			(_Key: string, Value: unknown): unknown => {
				if (
					typeof ArrayBuffer !== "undefined" &&
					Value instanceof ArrayBuffer
				) {
					return {
						$$vscode_array_buffer_reference$$: true,

						index: AddBuffer(Value),
					};
				}

				if (ArrayBuffer.isView(Value)) {
					const Type =
						WebviewArrayBufferViewTypes[
							(Value as any).constructor.name
						];

					if (Type !== undefined) {
						return {
							$$vscode_array_buffer_reference$$: true,

							index: AddBuffer(Value.buffer as ArrayBuffer),

							view: {
								byteLength: Value.byteLength,

								byteOffset: Value.byteOffset,

								type: Type,
							},
						};
					}
				}

				return Value;
			},
		);

		const Serialized = JSONText === undefined ? null : JSON.parse(JSONText);

		const Buffers: string[] = [];

		for (const Buffer of ArrayBuffers) {
			Buffers.push(EncodeBytesBase64(new Uint8Array(Buffer)));
		}

		return { buffers: Buffers, message: Serialized };
	} catch {
		try {
			const JSONText = JSON.stringify(Message);

			return {
				buffers: [],

				message: JSONText === undefined ? null : JSON.parse(JSONText),
			};
		} catch {
			return { buffers: [], message: null };
		}
	}
}

/** Splits a workbench `onMessage` event (`{ message, transfer }`) into its message and transfer list. */
function SplitWebviewEvent(Raw: unknown): {
	message: unknown;

	transfer: unknown;
} {
	if (
		Raw &&
		typeof Raw === "object" &&
		!Array.isArray(Raw) &&
		Object.prototype.hasOwnProperty.call(Raw, "message") &&
		(Object.prototype.hasOwnProperty.call(Raw, "transfer") ||
			Object.prototype.hasOwnProperty.call(Raw, "arrayBuffers"))
	) {
		const Record = Raw as Record<string, unknown>;

		return {
			message: Record["message"],

			transfer: Record["transfer"] ?? Record["arrayBuffers"],
		};
	}

	return { message: Raw, transfer: undefined };
}

/**
 * Builds the `webview.message` notification payload for one workbench message:
 * the serialized message stays wrapped in Sky's `{ message, transfer }` event
 * shape (so Cocoon unwraps exactly one level, as it did before binary support)
 * and the base64 buffers are also exposed as the top-level `buffers` field.
 */
function EncodeWebviewReceivedMessage(Raw: unknown): {
	message: { message: unknown; transfer: string[] };

	buffers: string[];
} {
	const { message } = SplitWebviewEvent(Raw);

	const Serialized = SerializeWebviewMessageForExt(message);

	return {
		buffers: Serialized.buffers,

		message: {
			message: Serialized.message,

			transfer: Serialized.buffers,
		},
	};
}

/**
 * Revives an ext-host `postMessage` payload (`message` + base64 `buffers`):
 * decodes the buffers and replaces the array-buffer placeholders in the
 * JSON-string message (or an already-parsed object) with real ArrayBuffers
 * and typed-array views.
 */
function DecodeWebviewPostedMessage(
	RawMessage: unknown,

	RawBuffers: unknown,
): { message: any; arrayBuffers: ArrayBuffer[] } {
	const ArrayBuffers = WebviewArrayBuffers(WebviewBufferList(RawBuffers));

	let Message: any = RawMessage;

	if (typeof Message === "string") {
		try {
			Message = JSON.parse(Message, ArrayBufferReviver(ArrayBuffers));
		} catch {
			/* keep the raw string */
		}
	} else if (
		ArrayBuffers.length > 0 &&
		Message &&
		typeof Message === "object"
	) {
		try {
			Message = JSON.parse(
				JSON.stringify(Message),

				ArrayBufferReviver(ArrayBuffers),
			);
		} catch {
			/* keep the parsed object */
		}
	}

	return { arrayBuffers: ArrayBuffers, message: Message };
}

/**
 * Unwraps a legacy `{ message, buffers | transfer | arrayBuffers }` payload
 * into the message value and its raw buffer list.
 */
function UnwrapWebviewMessagePayload(
	RawMessage: unknown,

	RawBuffers: unknown,
): { message: unknown; buffers: unknown } {
	if (
		RawMessage &&
		typeof RawMessage === "object" &&
		!Array.isArray(RawMessage) &&
		Object.prototype.hasOwnProperty.call(RawMessage, "message") &&
		(Object.prototype.hasOwnProperty.call(RawMessage, "buffers") ||
			Object.prototype.hasOwnProperty.call(RawMessage, "transfer") ||
			Object.prototype.hasOwnProperty.call(RawMessage, "arrayBuffers"))
	) {
		const Record = RawMessage as Record<string, unknown>;

		const WrappedBuffers =
			Record["buffers"] ?? Record["transfer"] ?? Record["arrayBuffers"];

		return {
			buffers: (
				Array.isArray(RawBuffers)
					? RawBuffers.length > 0
					: RawBuffers !== undefined && RawBuffers !== null
			)
				? RawBuffers
				: (WrappedBuffers ?? RawBuffers),

			message: Record["message"],
		};
	}

	return { buffers: RawBuffers, message: RawMessage };
}

/**
 * Picks the first non-empty buffer list from the payload's `buffers`,
 * `buffer`, `transfer` and `arrayBuffers` aliases; an explicit empty list is
 * kept when every alias is empty so "no binary" stays empty.
 */
function WebviewBuffersField(Payload: any): unknown {
	const Candidates = [
		Payload?.buffers,

		Payload?.buffer,

		Payload?.transfer,

		Payload?.arrayBuffers,
	];

	let FirstDefined: unknown;

	for (const Candidate of Candidates) {
		if (Candidate === undefined || Candidate === null) continue;

		if (FirstDefined === undefined) FirstDefined = Candidate;

		if (Array.isArray(Candidate) && Candidate.length === 0) continue;

		return Candidate;
	}

	return FirstDefined;
}

/**
 * Installs the webview panel, webview view and custom-editor handlers.
 *
 * Stock `MainThreadWebview*`/`MainThreadCustomEditors` receive raw ext-host
 * frames and own webview panels, views, serializers and custom-editor
 * providers in the workbench. Sky keeps `cel:webview:*` DOM relays and the
 * Mountain-origin panel map, but does not open/register a second workbench
 * object for ext-host-originated flows: `WebviewCreate`,
 * `WebviewRegisterView`, `WebviewRegisterCustomEditor`,
 * `WebviewUnregisterCustomEditor`, `registerSerializer` and
 * `unregisterSerializer` relay the DOM mirror and return before touching
 * workbench services or parking state. The yield decision is the generated
 * `SkyWebViewAdapter.NativeExtensionHostOwns()` policy consequence of the
 * ownership rows (runtime native-RPC gate; non-native shells keep the Sky
 * webview/custom-editor fallback).
 */

export default async (Dependencies: {
	Register: (
		Channel: string,

		Handler: (Payload: any) => void,
	) => Promise<void>;

	ApplyHTMLToWebView: (view: any, html: string) => string;

	Invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
}): Promise<void> => {
	const { ApplyHTMLToWebView, Invoke, Register } = Dependencies;

	// Sends one `cocoon:request` through Mountain's generic reverse bridge and
	// returns the ext-host reply.
	const CocoonRequest = async (
		Method: string,

		Payload: unknown,
	): Promise<any> => {
		try {
			return await Invoke("MountainIPCInvoke", {
				method: Channel.CocoonRequest,

				params: [Method, Payload],
			});
		} catch {
			return undefined;
		}
	};

	// Sends one `cocoon:notify` to the extension host, ignoring failures.
	const NotifyCocoon = (Method: string, Payload: unknown): void => {
		try {
			void Invoke("MountainIPCInvoke", {
				method: Channel.CocoonNotify,

				params: [Method, Payload],
			}).catch(() => null);
		} catch {
			/* swallow */
		}
	};

	// Runs one Mountain Track effect through the `DispatchFrontendCommand`
	// Tauri command. Custom-editor operations use the `webview.customEditor.*`
	// effect family instead of `cocoon:request` so Mountain's
	// `CustomEditorProvider` state (provider registry, document phase, edit
	// list, dirty/save flags) is updated on the same path that proxies to the
	// extension host. Returns `undefined` on failure.
	const MountainEffect = async (
		Method: string,

		Argument: unknown,
	): Promise<any> => {
		try {
			return await Invoke("DispatchFrontendCommand", {
				Argument,

				Command: Method,

				argument: Argument,

				command: Method,
			});
		} catch (Error) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`[SkyBridge] ${Method} failed`,

				{
					Detail:
						Error instanceof Error ? Error.message : String(Error),
					Source: "InstallWebView.ts:564",
					Tag: "sky-bridge",
				},
			);

			return undefined;
		}
	};

	// Per-view pending HTML cache. setHtml notifications can race ahead of
	// the WebviewViewService resolver chain: an extension may set
	// `view.webview.html = "<html>"` inside `resolveWebviewView` before
	// our resolver callback's `Registry.set(ViewID, WebviewView)` runs,
	// or before the workbench's pane is body-visible at all. Without a
	// cache the very first set-html for each view lands on a placeholder
	// or `undefined` and is dropped. Park the html keyed by viewId AND
	// handle so a late resolve can replay it onto the real workbench
	// `IOverlayWebview` via `setHtml(html)`.
	/** Pending webview HTML keyed by viewId. */
	const PendingWebViewHTML = new Map<string, string>();

	/** Pending webview HTML keyed by panel handle. */
	const PendingWebViewHTMLByHandle = new Map<string | number, string>();

	(globalThis as any).__CEL_WEBVIEW_PENDING_HTML__ = PendingWebViewHTML;

	(globalThis as any).__CEL_WEBVIEW_PENDING_HTML_BY_HANDLE__ =
		PendingWebViewHTMLByHandle;

	(globalThis as any).__CEL_WEBVIEW_APPLY_HTML__ = ApplyHTMLToWebView;

	/** Whether the first `WebviewCreate` diagnostic has been emitted. */
	let WebViewCreateFirstLogged = false;

	/**
	 * Resolves Mountain's 0-based `EditorGroupColumn` (`viewColumn` on the
	 * create/reveal payloads) to a workbench group id. `-2` is `SIDE_GROUP`;
	 * `-1`/absent is the active group.
	 */
	const ResolveShowGroup = (ViewColumn: unknown): unknown => {
		if (typeof ViewColumn !== "number" || !Number.isFinite(ViewColumn)) {
			return undefined;
		}

		if (ViewColumn === -2) return -2;

		if (ViewColumn < 0) return undefined;

		const EditorGroups: any = ReadCelService(CelServiceKey.EditorGroups);

		let Groups: any[] = [];

		try {
			Groups =
				typeof EditorGroups?.getGroups === "function"
					? (EditorGroups.getGroups(2) ?? [])
					: Array.isArray(EditorGroups?.groups)
						? EditorGroups.groups
						: [];
		} catch {
			Groups = [];
		}

		return Groups[Math.trunc(ViewColumn)]?.id;
	};

	// Sends one `cocoon:notify` webview event to the extension host, ignoring failures.
	const NotifyForPanel = (Method: string, NotifyPayload: any): void => {
		try {
			const Inv = HostInvoke();

			if (typeof Inv !== "function") return;

			Inv("MountainIPCInvoke", {
				method: Channel.CocoonNotify,
				params: [Method, NotifyPayload],
			}).catch(() => null);
		} catch {
			/* swallow */
		}
	};

	/** One panel create descriptor kept while the workbench `openWebview` service is unavailable. */
	interface PendingWebViewCreate {
		Handle: string | number;

		ViewType: string;

		Title: string;

		IconPath: unknown;

		ExtensionOptions: Record<string, unknown>;

		PreserveFocus: boolean;

		ViewColumn: unknown;

		Origin: string;
	}

	/** Panel create descriptors awaiting a workbench `openWebview` service, keyed by handle. */
	const PendingWebViewCreates = new Map<string | number, PendingWebViewCreate>();

	(globalThis as any).__CEL_WEBVIEW_PENDING_CREATES__ = PendingWebViewCreates;

	/**
	 * Materialises one parked panel create through the workbench
	 * `IWebviewWorkbenchService.openWebview` and wires its events. Returns the
	 * failure reason when the panel cannot be created yet so the caller keeps
	 * the descriptor pending and reports the cause.
	 */
	const MaterializeWebViewPanel = (
		Descriptor: PendingWebViewCreate,
	): { Materialized: boolean; Reason: string } => {
		if (SkyWebViewAdapter.NativeExtensionHostOwns()) {
			return { Materialized: false, Reason: "native-stock-owner" };
		}

		if (!Descriptor.ViewType) {
			return { Materialized: false, Reason: "missing-view-type" };
		}

		let WebviewPanels: any;

		try {
			WebviewPanels = ReadCelService(CelServiceKey.WebviewPanels);
		} catch {
			WebviewPanels = undefined;
		}

		if (
			!WebviewPanels ||
			typeof WebviewPanels.openWebview !== "function"
		) {
			return { Materialized: false, Reason: "openWebview-unavailable" };
		}

		const ShowOptions: Record<string, unknown> = {
			preserveFocus: Descriptor.PreserveFocus === true,
		};

		const ShowGroup = ResolveShowGroup(Descriptor.ViewColumn);

		if (ShowGroup !== undefined) ShowOptions["group"] = ShowGroup;

		let RealWebviewInput: any = null;

		let RealOverlayWebview: any = null;

		try {
			const WebviewInput = WebviewPanels.openWebview(
				{
					contentOptions: {
						allowForms:
							Descriptor.ExtensionOptions["enableForms"] !== false,
						allowScripts:
							Descriptor.ExtensionOptions["enableScripts"] !==
							false,
						// localResourceRoots default = no restrictions;
						// extensions populate this via webview.setOptions
						// once they've activated. Leaving it undefined
						// (= unrestricted in upstream) prevents the
						// "blocked extension resource" failure mode on
						// first paint.
						localResourceRoots:
							(Descriptor.ExtensionOptions as any)
								.localResourceRoots ?? undefined,
					},
					extension: undefined,
					// `disableServiceWorker: true` matches the Rest
					// `Rewrite::Shapes::Webview::ServiceWorker::Patch_Service_Worker`
					// transform (applied by `Rewrite::Shapes::Webview::Apply`
					// to the `vs/workbench/contrib/webview/browser/pre/index.html`
					// suffix) that strips SW registration from `pre/index.html`.
					// WKWebView in Tauri refuses to register SWs on
					// `vscode-webview://` so leaving SW enabled stalls
					// the iframe handshake forever.
					options: {
						disableServiceWorker: true,
						// `enableFindWidget` defaults to false in upstream VS Code.
						// Extensions that want the find widget in their webview
						// can pass `enableFindWidget: true` in options.
						enableFindWidget: Boolean(
							Descriptor.ExtensionOptions["enableFindWidget"],
						),
						// Default to retaining DOM when hidden (matches upstream
						// behaviour for most panels). Extensions can override via
						// `options.retainContextWhenHidden: false`.
						retainContextWhenHidden:
							Descriptor.ExtensionOptions[
								"retainContextWhenHidden"
							] !== false,
					},
					origin: Descriptor.Origin,
					providedViewType: Descriptor.ViewType,
					title: Descriptor.Title,
				},

				Descriptor.ViewType,

				Descriptor.Title,

				Descriptor.IconPath,

				ShowOptions,
			);

			RealWebviewInput = WebviewInput ?? null;

			RealOverlayWebview = WebviewInput?.webview ?? null;
		} catch (Error) {
			return {
				Materialized: false,
				Reason: `openWebview-failed: ${Error instanceof Error ? Error.message : String(Error)}`,
			};
		}

		if (
			!RealOverlayWebview ||
			typeof RealOverlayWebview.setHtml !== "function"
		) {
			return {
				Materialized: false,
				Reason: "openWebview-returned-no-webview",
			};
		}

		const Handle = Descriptor.Handle;

		const HandleRegistry: Map<string | number, any> = ((
			globalThis as any
		).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ ??= new Map());

		HandleRegistry.set(Handle, {
			input: RealWebviewInput,
			webview: RealOverlayWebview,
		});

		// Subscribe to the panel webview's events and forward them to
		// the extension via Cocoon's emitter. Without these subscriptions
		// extensions get a non-functional panel: postMessage from the
		// iframe never reaches their `webview.onDidReceiveMessage`
		// listener, `panel.onDidDispose` never fires when the user
		// closes the editor tab, and `panel.onDidChangeViewState`
		// stays silent through every group-change.
		try {
			RealOverlayWebview.onMessage?.((Message: unknown) => {
				const Encoded = EncodeWebviewReceivedMessage(Message);

				NotifyForPanel("webview.message", {
					buffers: Encoded.buffers,
					handle: Handle,
					message: Encoded.message,
				});
			});
		} catch {
			/* swallow */
		}

		// IEditorService-driven viewState pushes. The WebviewInput
		// extends EditorInput, so `onWillDispose` fires when the user
		// closes the tab (or the editor is replaced).
		try {
			RealWebviewInput?.onWillDispose?.(() => {
				NotifyForPanel("webview.dispose", { handle: Handle });

				HandleRegistry.delete(Handle);
			});
		} catch {
			/* swallow */
		}

		// Active / visible tracking: hook IEditorService.onDidActiveEditorChange
		// once globally and route per-handle. We don't have a per-input
		// visibility event; the active-change emitter is the closest
		// approximation upstream's MainThreadWebviewPanels uses too.
		try {
			const EditorService = ReadCelService(CelServiceKey.Editor);

			if (
				EditorService &&
				typeof EditorService.onDidActiveEditorChange === "function"
			) {
				const Subscription = EditorService.onDidActiveEditorChange(
					() => {
						const IsActive =
							EditorService.activeEditor === RealWebviewInput;

						NotifyForPanel("webview.viewState", {
							active: IsActive,
							handle: Handle,
							viewColumn: 1,
							visible: IsActive,
						});
					},
				);

				RealWebviewInput?.onWillDispose?.(() => {
					try {
						Subscription?.dispose?.();
					} catch {
						/* swallow */
					}
				});
			}
		} catch {
			/* swallow */
		}

		// If any HTML arrived BEFORE openWebview returned (race against
		// the extension's `panel.webview.html = "..."` setter that runs
		// inside `createWebviewPanel`), replay it now so first paint
		// doesn't miss.
		try {
			const Pending = PendingWebViewHTMLByHandle.get(Handle);

			if (Pending) {
				RealOverlayWebview.setHtml(Pending);
			}
		} catch {
			/* swallow */
		}

		return { Materialized: true, Reason: "WebviewInput" };
	};

	/** Retries one pending panel create after the workbench service may have appeared. */
	const RetryPendingWebViewCreate = (Handle: string | number): boolean => {
		let Key: string | number | undefined;

		if (PendingWebViewCreates.has(Handle)) {
			Key = Handle;
		} else if (
			typeof Handle === "string" &&
			Handle !== "" &&
			Number.isFinite(Number(Handle)) &&
			PendingWebViewCreates.has(Number(Handle))
		) {
			Key = Number(Handle);
		} else if (
			typeof Handle === "number" &&
			PendingWebViewCreates.has(String(Handle))
		) {
			Key = String(Handle);
		}

		if (Key === undefined) return false;

		const Descriptor = PendingWebViewCreates.get(Key)!;

		const Outcome = MaterializeWebViewPanel(Descriptor);

		if (!Outcome.Materialized) return false;

		PendingWebViewCreates.delete(Key);

		return true;
	};

	await Register(SkyEvent.WebviewCreate, (Payload: any) => {
		// Stock `MainThreadWebviewPanels` owns `$createWebviewPanel` under
		// native extension-host RPC; Sky never parks a second panel for it.
		if (SkyWebViewAdapter.NativeExtensionHostOwns()) return;

		const Handle =
			Payload?.handle != null
				? Payload.handle
				: Array.isArray(Payload?.args)
					? Payload.args[0]
					: undefined;

		if (Handle == null) return;

		const ViewType = String(Payload?.viewType ?? Payload?.args?.[1] ?? "");

		const Title = String(
			Payload?.title ?? Payload?.args?.[2] ?? ViewType ?? "",
		);

		// Extension-provided options from `createWebviewPanel(viewType, title, showOptions, options)`.
		// Cocoon's CreateWebviewPanel.ts forwards them as `Payload.options`. These override
		// hardcoded defaults for `retainContextWhenHidden`, `enableFindWidget`, `enableScripts`,
		// and `enableForms` so extensions that explicitly opt-out of context retention
		// (e.g. lightweight stateless panels) aren't forced into the keep-alive path.
		const ExtensionOptions: Record<string, unknown> =
			Payload?.options != null &&
			typeof Payload.options === "object" &&
			!Array.isArray(Payload.options)
				? (Payload.options as Record<string, unknown>)
				: {};

		// `showOptions` from `createWebviewPanel(viewType, title, showOptions,
		// options)`: Mountain sends the 0-based `viewColumn` and `preserveFocus`
		// on the named payload (or in `args[4]` for the legacy positional arm).
		const ShowSource =
			Payload?.preserveFocus !== undefined ||
			Payload?.viewColumn !== undefined
				? {
						preserveFocus: Payload?.preserveFocus,
						viewColumn: Payload?.viewColumn,
					}
				: Payload?.args?.[4] && typeof Payload.args[4] === "object"
					? Payload.args[4]
					: {};

		// Origin must be stable per (viewType, extensionId) for
		// session storage / cookies to stick. Use the viewType as a
		// best-effort stable seed - real extension identity isn't
		// available on the Sky side, so this approximates upstream's
		// `ExtensionKeyedWebviewOriginStore`.
		const Descriptor: PendingWebViewCreate = {
			ExtensionOptions,

			Handle,

			IconPath: Payload?.iconPath ?? undefined,

			Origin: `webview-panel-${ViewType}`,

			PreserveFocus: ShowSource?.preserveFocus === true,

			Title,

			ViewColumn: ShowSource?.viewColumn,

			ViewType,
		};

		const Outcome = MaterializeWebViewPanel(Descriptor);

		if (Outcome.Materialized) {
			PendingWebViewCreates.delete(Handle);
		} else {
			// Keep the descriptor so a later set-html/reveal retries once the
			// workbench `openWebview` service is available; no fake webview is
			// parked and the pending HTML maps still cache content by handle.
			PendingWebViewCreates.set(Handle, Descriptor);
		}

		if (!WebViewCreateFirstLogged) {
			WebViewCreateFirstLogged = true;

			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`first-create handle=${String(Handle)} viewType=${ViewType} title=${Title} backedBy=${Outcome.Materialized ? "WebviewInput" : `pending(${Outcome.Reason})`}`,

				{
					Source: "InstallWebView.ts:923",
					Tag: "webview-bridge",
				},
			);
		}
	});

	// Extension-initiated webview content updates. The canonical channel
	// is the kebab-case `sky://webview/set-html` (see `SkyEvent.ts` for
	// the single source of truth). The earlier camelCase fan-out over
	// `setTitle`/`setIconPath`/`setHtml` had no matching Mountain emitter
	// for the first two, and the third is covered by `SkyEvent.WebviewSetHTML`.
	//
	// Webview-view html-bridge: when a Cocoon-side
	// `resolveWebviewView` callback sets `view.webview.html = X`,
	// `WindowNamespace.ts:WebviewViewBuilders` fires
	// `webview.setHtml` notification with `{handle, viewId, html}`.
	// Mountain's `WebviewLifecycle.rs` re-emits as `sky://webview/set-html`.
	// Look up the parked workbench `WebviewView` (pinned by
	// `sky://webview/registerView` listener at registration time) by
	// viewId and apply the html to its real `webview.html` setter so
	// the panel paints. Falls back to `cel:webview:set-html` DOM event
	// for any Sky-side observer that wants the raw payload.
	/** Whether the first `WebviewSetHTML` diagnostic has been emitted. */
	let WebViewSetHTMLFirstLogged = false;

	await Register(SkyEvent.WebviewSetHTML, (Payload: any) => {
		// Mountain's Effect-dispatcher path emits the payload directly
		// from Cocoon's `{ handle, viewId, html }` (webview-view path)
		// or translated `{ method, handle, html, args }` (panel path).
		// Both shapes are accepted - read every viable key, then resolve
		// a view by viewId first (most common), then fall back to a
		// handle→view registry lookup so panel-mode webviews still get
		// their html applied.
		const ViewID: string = String(Payload?.viewId ?? "");

		const Handle: string | number =
			Payload?.handle != null ? Payload.handle : "";

		const HTMLString: string = String(
			Payload?.html ?? Payload?.value ?? "",
		);

		Relay("cel:webview:set-html", Payload);

		// Always cache so a late resolve can replay - even if a parked
		// view was found, the resolver may build a fresh proxy on
		// re-attach and we want the latest html available.
		if (ViewID) {
			PendingWebViewHTML.set(ViewID, HTMLString);
		}

		if (Handle !== "") {
			PendingWebViewHTMLByHandle.set(Handle, HTMLString);
		}

		// A panel create parked while `openWebview` was unavailable is retried
		// now that the workbench service may have appeared; the freshly parked
		// overlay then receives the HTML below.
		if (Handle !== "") RetryPendingWebViewCreate(Handle);

		const Registry: Map<string, any> | undefined = (globalThis as any)
			.__CEL_WEBVIEW_VIEWS__;

		const HandleRegistry: Map<string | number, any> | undefined = (
			globalThis as any
		).__CEL_WEBVIEW_VIEWS_BY_HANDLE__;

		const ParkedView =
			(ViewID && Registry?.get(ViewID)) ||
			(Handle !== "" && HandleRegistry?.get(Handle));

		const Applied = ApplyHTMLToWebView(ParkedView, HTMLString);

		// One-time confirmation log for the FIRST set-html that arrives.
		// Tells us at-a-glance whether the bridge sees the kebab-case
		// channel + canonicalised payload AND which apply-strategy hit.
		if (!WebViewSetHTMLFirstLogged) {
			WebViewSetHTMLFirstLogged = true;

			// Snapshot the first 320 chars + the first <script src=...>
			// match so log dissection can tell at-a-glance whether
			// Roo's HTML actually carries its bundle reference. Strip
			// nonces from the snapshot since they vary per-resolve and
			// would defeat string-matching across runs. The script-src
			// tag is the single most informative data point on a paint
			// failure: if the workbench wrote html but the iframe's
			// React app never mounted, the script src tells us whether
			// the bundle URL resolves to an extension asset or to a
			// 404 / sourcemap-probe placeholder.
			const Snapshot = HTMLString.slice(0, 320).replace(
				/nonce="[^"]+"/g,

				'nonce="..."',
			);

			const ScriptMatch = HTMLString.match(
				/<script[^>]+src=["']([^"']+)["']/,
			);

			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`first-set-html viewId=${ViewID} handle=${String(Handle)} htmlLen=${HTMLString.length} parkedViewFound=${!!ParkedView} applied=${Applied} hasRegistry=${!!Registry} hasHandleRegistry=${!!HandleRegistry} scriptSrc=${ScriptMatch?.[1] ?? "<none>"} snapshot=${JSON.stringify(Snapshot)}`,

				{
					Source: "InstallWebView.ts:1019",
					Tag: "webview-bridge",
				},
			);

			// Store globally so the debug server /eval can query it
			(globalThis as any).__CEL_LAST_SET_HTML_INFO__ = {
				applied: Applied,
				handle: Handle,
				hasHandleRegistry: !!HandleRegistry,
				hasRegistry: !!Registry,
				htmlLen: HTMLString.length,
				parkedViewFound: !!ParkedView,
				scriptSrc: ScriptMatch?.[1] ?? "<none>",
				ts: SystemClock.WallMillis(),
				viewId: ViewID,
			};
		}

		// Also store on EVERY set-html (not just first)
		(globalThis as any).__CEL_LATEST_SET_HTML_INFO__ = {
			applied: Applied,
			handle: Handle,
			hasHandleRegistry: !!HandleRegistry,
			hasRegistry: !!Registry,
			htmlLen: HTMLString.length,
			parkedViewFound: !!ParkedView,
			scriptSrc: "<none> (not in scope)",
			ts: SystemClock.WallMillis(),
			viewId: ViewID,
		};
	});

	// Webview-view metadata: Cocoon `view.title = X` / `view.description
	// = X` / `view.badge = X` setters fire `webview.updateView`.
	// `webview.setTitle` - extension set webview panel title via
	// `panel.title = "..."`. Forward to the parked overlay if available.
	await Register(SkyEvent.WebviewSetTitle, (Payload: any) => {
		Relay("cel:webview:setTitle", Payload);

		const Handle: string | number =
			Payload?.handle ?? Payload?.viewId ?? "";

		const Title: string = String(Payload?.title ?? Payload?.value ?? "");

		if (!Title) return;

		const Entry = (
			(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ as
				Map<string | number, any> | undefined satisfies
				Map<string | number, any> | undefined
		)?.get(Handle);

		if (!Entry) return;

		try {
			// Panels own their label on the `WebviewInput`; the overlay webview
			// only mirrors it. Prefer the input so the editor tab title changes
			// as well as the iframe title.
			if (typeof Entry?.input?.setWebviewTitle === "function") {
				Entry.input.setWebviewTitle(Title);
			} else {
				const Webview = Entry?.webview ?? Entry;

				if (typeof Webview?.setTitle === "function")
					Webview.setTitle(Title);
			}
		} catch {}
	});

	// `webview.setIconPath` - extension set webview panel icon.
	await Register(SkyEvent.WebviewSetIconPath, (Payload: any) => {
		Relay("cel:webview:setIconPath", Payload);

		const Handle: string | number =
			Payload?.handle ?? Payload?.viewId ?? "";

		const RawIcon =
			Payload?.iconPath ?? Payload?.value ?? Payload?.icon ?? undefined;

		if (RawIcon == null) return;

		const Entry = (
			(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ as
				Map<string | number, any> | undefined
		)?.get(Handle);

		if (!Entry) return;

		try {
			const URI = ReadCelService(CelServiceKey.URI);

			// The ext host sends serialized URIs (`{ scheme, path, ... }`);
			// `WebviewInput.iconPath` expects revived `URI` instances (or a
			// `ThemeIcon` with an `id`).
			const Icon =
				typeof RawIcon === "object" &&
				typeof (RawIcon as any).id !== "string" &&
				URI &&
				typeof URI.revive === "function"
					? {
							dark: URI.revive((RawIcon as any).dark),
							light: URI.revive((RawIcon as any).light),
						}
					: RawIcon;

			if (Entry?.input) Entry.input.iconPath = Icon;
		} catch {
			/* non-fatal: icon stays unchanged */
		}
	});

	// `webview.updateView` notification with `{handle, viewId, title,
	// description, badge}`. Apply each non-null field to the parked
	// workbench `WebviewView`. `null` is the proxy's "explicitly unset"
	// wire form (TS undefined doesn't survive JSON), so treat null as
	// no-change.
	await Register(SkyEvent.WebviewUpdateView, (Payload: any) => {
		const ViewID: string = String(Payload?.viewId ?? "");

		const Handle: string | number = Payload?.handle ?? "";

		Relay("cel:webview:updateView", Payload);

		if (!ViewID && Handle === "") return;

		// MainThread `$setWebviewViewTitle` / `$setWebviewViewDescription` /
		// `$setWebviewViewBadge` carry the ext-host handle, not the view id;
		// Cocoon's `webview.updateView` notification carries the view id. Look
		// the parked view up through both registries.
		const ParkedView =
			(ViewID &&
				(globalThis as any).__CEL_WEBVIEW_VIEWS__?.get?.(ViewID)) ||
			(Handle !== "" &&
				(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__?.get?.(
					Handle,
				));

		if (!ParkedView) return;

		try {
			if (Payload?.title != null)
				ParkedView.title = String(Payload.title);

			if (Payload?.description != null)
				ParkedView.description = String(Payload.description);

			if (Payload?.badge != null) ParkedView.badge = Payload.badge;
		} catch (_e) {
			/* swallow */
		}
	});

	// Webview options: `webview.setOptions` notification (via WebviewLifecycle)
	// and `webview.setOptions` sendRequest (via Webview.rs effect). Both now
	// emit `sky://webview/setOptions`. Applies `enableScripts`, `enableForms`,
	// `localResourceRoots` etc. to the parked overlay webview.
	await Register(SkyEvent.WebviewSetOptions, (Payload: any) => {
		const Handle: string | number =
			Payload?.handle ?? Payload?.viewId ?? "";

		const Options = Payload?.options ?? Payload;

		Relay("cel:webview:setOptions", Payload);

		if (!Options) return;

		const Registry: Map<string, any> | undefined = (globalThis as any)
			.__CEL_WEBVIEW_VIEWS__;

		const HandleRegistry: Map<string | number, any> | undefined = (
			globalThis as any
		).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ as
			Map<string | number, any> | undefined;

		const Entry =
			(typeof Handle === "string" && Registry?.get(Handle)) ||
			HandleRegistry?.get(Handle);

		if (!Entry) return;

		try {
			const Webview = Entry?.webview ?? Entry;

			if (typeof Webview?.setOptions === "function") {
				Webview.setOptions(Options);
			} else if (Webview) {
				// `IOverlayWebview` (panels and views) exposes the mutable
				// content options as the `contentOptions` setter.
				Webview.contentOptions = Options;
			}
		} catch {
			/* swallow */
		}
	});

	// Webview-view post-message bridge: Cocoon `view.webview.postMessage(msg)`
	// fires `webview.postMessage` notification with `{handle, viewId,
	// message}`. This listener relays a `cel:webview:post-message` DOM
	// event regardless, then forwards into the parked workbench view's
	// webview when a viewId or handle match exists.
	await Register(SkyEvent.WebviewPostMessage, (Payload: any) => {
		const ViewID: string = String(Payload?.viewId ?? "");

		const Handle: string | number =
			Payload?.handle != null ? Payload.handle : "";

		// Stock `$postMessage(handle, jsonMessage, ...buffers)` sends the
		// message serialized as a JSON string plus base64 `buffers`; legacy
		// senders may pass the `{ message, transfer }` wrapper. Decode both
		// into the value and ArrayBuffers the iframe expects.
		const Unwrapped = UnwrapWebviewMessagePayload(
			Payload?.message,

			WebviewBuffersField(Payload),
		);

		const RawMessage = Unwrapped.message;

		const { arrayBuffers, message: Message } = DecodeWebviewPostedMessage(
			RawMessage,

			Unwrapped.buffers,
		);

		Relay("cel:webview:post-message", {
			...Payload,
			viewId: ViewID,
			message: RawMessage,
		});

		// Resolution priority: viewId → sidebar `IWebviewViewService` view;
		// handle → editor-area panel created via `IWebviewWorkbenchService`.
		// Stock VS Code's MainThreadWebviewPanels keys panels by `handle`;
		// our Cocoon proxy in CreateWebviewPanel.ts mirrors that, so the
		// fallback by-handle lookup is what makes panel-mode postMessage
		// actually reach the iframe. Previously only viewId was checked,
		// silently dropping every panel-mode postMessage.
		const Registry: Map<string, any> | undefined = (globalThis as any)
			.__CEL_WEBVIEW_VIEWS__;

		const HandleRegistry: Map<string | number, any> | undefined = (
			globalThis as any
		).__CEL_WEBVIEW_VIEWS_BY_HANDLE__;

		const Target =
			(ViewID && Registry?.get(ViewID)) ||
			(Handle !== "" && HandleRegistry?.get(Handle));

		const Webview = Target?.webview ?? Target;

		if (typeof Webview?.postMessage !== "function") return;

		try {
			if (arrayBuffers.length > 0) {
				Webview.postMessage(Message, arrayBuffers);
			} else {
				Webview.postMessage(Message);
			}
		} catch {
			/* swallow - dead webview, message simply drops */
		}
	});

	// Legacy `webview.postMessage` notification: Mountain's
	// `SkyEmit::WebviewPostMessage` emits `sky://webview/message` with
	// `{ method, panelID, params }`; `params` is the message. Post it into the
	// parked panel so the iframe receives it through the same path as the
	// kebab-case `post-message` channel.
	await Register(SkyEvent.WebviewMessage, (Payload: any) => {
		const Handle: string | number =
			Payload?.panelID || Payload?.handle || Payload?.viewId || "";

		// DOM mirror for the legacy `{ method, panelID, params }` shape. This
		// used to be a second `Register` in `InstallTasksAndDecorations.ts`
		// that the first-owner-wins dedupe skipped; keeping the mirror beside
		// the iframe post preserves `cel:webview:message` without a second
		// listener.
		Relay("cel:webview:message", {
			method: Payload?.method,
			panelID: Payload?.panelID,
			params: Payload?.params,
		});

		if (Handle === "") return;

		const Target = (
			(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ satisfies
				Map<string | number, any> | undefined
		)?.get(Handle);

		const Webview = Target?.webview ?? Target;

		if (typeof Webview?.postMessage !== "function") return;

		const Unwrapped = UnwrapWebviewMessagePayload(
			Payload?.params ?? Payload?.message,

			WebviewBuffersField(Payload),
		);

		const { arrayBuffers, message: Message } = DecodeWebviewPostedMessage(
			Unwrapped.message,

			Unwrapped.buffers,
		);

		try {
			if (arrayBuffers.length > 0) {
				Webview.postMessage(Message, arrayBuffers);
			} else {
				Webview.postMessage(Message);
			}
		} catch {
			/* swallow - dead webview, message simply drops */
		}
	});

	// ---- Webview views (sidebar/panel webview content) ----
	// `vscode.window.registerWebviewViewProvider(viewId, provider)` from
	// an extension flows: Cocoon `WindowNamespace.ts:883` issues
	// `webview.registerView` RPC → Mountain
	// `Track/Effect/CreateEffectForRequest/Webview/Matches.rs` matches the
	// method, emits `sky://webview/registerView` with payload
	// `{ method, handle, args: [Handle, ViewID] }`. Without a Sky
	// listener the registration is invisible to the workbench's
	// `IWebviewViewService` registry, so when the user clicks an
	// extension's activity-bar icon the panel sits empty - the
	// resolver chain never fires. Register a workbench resolver here
	// that, when the workbench calls `resolve(webview, ct)`, posts a
	// `webview.resolveView` reverse-RPC back through Cocoon's
	// `RequestRoutingHandler.ts:294` which fans out to
	// `Provider.resolveWebviewView(view, ctx)` and the extension
	// populates `view.webview.html`.
	/** Map of registered viewId to its Cocoon handle. */
	const WebviewViewResolvers = new Map<string, number>();

	/** Disposables returned by `IWebviewViewService.register`, keyed by viewId. */
	const WebviewViewResolverDisposables = new Map<string, any>();

	// Once-per-session diagnostic so we can confirm at-a-glance from
	// `Mountain.dev.log` that this listener is actually wired into the
	// bundle, what shape Mountain hands us, and whether ViewID resolves.
	// Without this the listener was an opaque no-op when something
	// upstream (gRPC drop, payload-shape drift, missing __CEL_SERVICES__)
	// silently broke the registration chain. Subsequent emits stay quiet
	// so extension-host re-registration after a hot-reload doesn't spam
	// the IPC channel.
	/** Whether the first `WebviewRegisterView` diagnostic has been emitted. */
	let WebViewRegisterViewFirstLogged = false;

	await Register(SkyEvent.WebviewRegisterView, (Payload: any) => {
		const Args = Array.isArray(Payload?.args) ? Payload.args : [];

		const HandleArg = Args[0] ?? Payload?.handle;

		// Stock `$registerWebviewViewProvider(extensionData, viewType, options)`
		// has no handle at index 0; the object is the extension data. Cocoon's
		// `webview.registerView` carries `[handle, viewId]`. Only a scalar is a
		// handle.
		const Handle =
			HandleArg != null && typeof HandleArg !== "object"
				? HandleArg
				: undefined;

		const ViewID: string = String(
			Payload?.viewId ??
				Payload?.viewType ??
				(typeof Args[1] === "string" ? Args[1] : ""),
		);

		if (!ViewID) return;

		// The DOM mirror stays live in every mode so Sky-side observers see
		// every registration; stock `MainThreadWebviewViews` owns the provider
		// registration under native extension-host RPC, so the fallback resolver,
		// broker claim, openView nudge and probes below stay non-native only.
		try {
			Relay("cel:webview:registerView", {
				handle: Handle,
				payload: Payload,
				viewId: ViewID,
			});
		} catch (DispatchError) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`webview/registerView CustomEvent dispatch failed for ${ViewID}: ${DispatchError instanceof Error ? DispatchError.message : String(DispatchError)}`,

				{
					Source: "InstallWebView.ts:1428",
					Tag: "sky-bridge",
				},
			);
		}

		if (SkyWebViewAdapter.NativeExtensionHostOwns()) return;

		if (!WebViewRegisterViewFirstLogged) {
			WebViewRegisterViewFirstLogged = true;

			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`first-registerView viewId=${ViewID} handle=${String(Handle)} hasArgs=${Array.isArray(Payload?.args)} hasViewIDKey=${typeof Payload?.viewId !== "undefined"} hasServices=${typeof ReadCelService() === "object"} hasRegister=${typeof ReadCelService(CelServiceKey.WebviewViews)?.register === "function"}`,

				{
					Source: "InstallWebView.ts:1394",
					Tag: "webview-bridge",
				},
			);
		}

		// Defensive: a malformed payload (Mountain emit shape drift,
		// missing handle, etc.) shouldn't kill the rest of the
		// listener pipeline. Track + DOM-dispatch are best-effort;
		// the WebviewViewService.register call below is what actually
		// makes the panel work, so isolate failures so one doesn't
		// cascade into the other.
		try {
			WebviewViewResolvers.set(
				ViewID,

				Handle == null ? Number.NaN : Number(Handle),
			);
		} catch {
			/* Map.set on a non-string viewId is unreachable since we
			 * String()-coerced above, but keep the guard so a future
			 * payload-shape change can't poison the registry */
		}

		// Failure-only trace - the original log fired on every
		// webview-register event, saturating the IPC channel during
		// extension boot. The triage value lives entirely in the
		// `hasRegister=false` case: when the workbench service is
		// missing we want to know why webviews aren't attaching.
		try {
			const Services: any = ReadCelService();

			if (!Services?.WebviewViews?.register) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					`registerView viewId=${ViewID} handle=${Handle} hasRegister=false`,

					{
						Source: "InstallWebView.ts:1444",
						Tag: "webview-bridge",
					},
				);

				return;
			}

			const Accepted = GlobalProviderRegistrationBroker.ReplaceWebview(
				ViewID,

				"Sky/Bridge",
			);

			if (!Accepted.Ok) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					`registerView refused viewId=${ViewID} code=${Accepted.Refusal.Code} message=${Accepted.Refusal.Message}`,

					{
						Source: "InstallWebView.ts:1459",
						Tag: "webview-bridge",
					},
				);

				return;
			}

			// Probe the workbench's `_resolvers` map straight after the
			// register call. If it doesn't contain our viewType the
			// `_resolvers` reference is on a different instance than the
			// one the WebviewViewPane uses, which is the only remaining
			// explanation for register-completes-but-resolver-never-fires.
			// A hot-reload or re-registration must replace the previous
			// resolver instead of throwing "already registered" forever.
			try {
				WebviewViewResolverDisposables.get(ViewID)?.dispose?.();
			} catch {
				/* swallow */
			}

			WebviewViewResolverDisposables.delete(ViewID);

			const Disposable = SkyWebViewAdapter.NativeExtensionHostOwns()
				? undefined
				: Services.WebviewViews.register(ViewID, {
						resolve: async (
							WebviewView: any,

							_Cancellation: any,
						) => {
							// Stock `$registerWebviewViewProvider` has no handle yet:
							// the handle is minted when the workbench resolves the
							// view and is passed to `$resolveWebviewView`. Mint one
							// here so the extension host, the reverse request and the
							// handle registry all agree on the same value.
							const ViewHandle =
								Handle != null && Handle !== ""
									? Handle
									: `cel-view-${ViewID}-${MintRequestID()}`;

							// Unconditional entry trace - fires the moment the
							// workbench's WebviewViewService.register / resolve
							// path invokes our resolver, BEFORE any local logic
							// can throw. Without this we cannot distinguish
							// "workbench never called us" from "workbench called
							// us but something inside this callback errored".
							try {
								RecordDiagnostic(
									DiagnosticEvent.BridgeServiceCallFailed,

									`resolve-enter viewId=${ViewID} handle=${String(ViewHandle)} hasWebView=${!!WebviewView?.webview}`,

									{
										Source: "InstallWebView.ts:1508",
										Tag: "webview-bridge",
									},
								);
							} catch {
								/* invoke may be unavailable mid-teardown */
							}

							// Bridge the workbench-supplied WebviewView into a
							// Cocoon-visible reference. The extension's
							// `resolveWebviewView(view, ctx)` callback runs in
							// Cocoon and sets `view.webview.html = '<html>'`,
							// `view.webview.postMessage(msg)`, etc. These calls
							// can't cross the IPC boundary directly because the
							// real `view.webview` is a workbench-internal object.
							// Park the workbench view in a window-scoped registry
							// keyed by viewId; when Cocoon's provider populates
							// `view.webview.html` the webview sends a
							// `webview.setHtml` notification that Mountain
							// forwards to `sky://webview/set-html` - a listener
							// downstream applies the html to this parked view.
							try {
								(
									((
										globalThis as any
									).__CEL_WEBVIEW_VIEWS__ ??=
										new Map()) satisfies Map<string, any>
								).set(ViewID, WebviewView);

								// Also register by handle so the set-html listener
								// can fall back to a handle lookup for payloads that
								// don't carry viewId (panel-mode webviews).
								const HandleRegistry: Map<
									string | number,
									any
								> = ((
									globalThis as any
								).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ ??=
									new Map());

								if (ViewHandle != null && ViewHandle !== "") {
									HandleRegistry.set(ViewHandle, WebviewView);
								}

								// Drain any pending HTML that arrived BEFORE this
								// resolver fired. Cocoon's `view.webview.html =
								// "<html>"` setter inside `resolveWebviewView` runs
								// synchronously after the extension's activate(),
								// which can race ahead of our resolver callback;
								// without the replay the very first iframe content
								// is dropped and the panel sits at the spinner
								// even though the chain is wired correctly.
								const PendingByViewID:
									Map<string, string> | undefined = (
									globalThis as any
								).__CEL_WEBVIEW_PENDING_HTML__;

								const PendingByHandle:
									Map<string | number, string> | undefined = (
									globalThis as any
								).__CEL_WEBVIEW_PENDING_HTML_BY_HANDLE__;

								const ApplyHTML = (globalThis as any)
									.__CEL_WEBVIEW_APPLY_HTML__ as
									| ((view: any, html: string) => string)
									| undefined;

								const PendingHTML =
									(ViewID && PendingByViewID?.get(ViewID)) ||
									(ViewHandle != null &&
										ViewHandle !== "" &&
										PendingByHandle?.get(ViewHandle)) ||
									"";

								let ReplayApplied: string | "none" = "none";

								if (
									PendingHTML &&
									typeof ApplyHTML === "function"
								) {
									ReplayApplied = ApplyHTML(
										WebviewView,

										PendingHTML,
									);
								}

								RecordDiagnostic(
									DiagnosticEvent.BridgeServiceCallFailed,

									`resolve viewId=${ViewID} handle=${String(ViewHandle)} hasWebView=${!!WebviewView?.webview} replayApplied=${String(ReplayApplied)} replayLen=${PendingHTML.length}`,

									{
										Source: "InstallWebView.ts:1596",
										Tag: "webview-bridge",
									},
								);
							} catch (_e) {
								/* ignore */
							}

							// Forward workbench → extension events into Cocoon's
							// notification stream. Each subscribe returns a
							// disposable; the workbench will dispose the View
							// when the panel goes away which triggers `onDispose`
							// here, where we send the dispose notification AND
							// drop the registry entry so subsequent setHtml
							// calls don't paint into a dead view.
							const Notify = (
								Method: string,

								NotifyPayload: any,
							) => {
								try {
									const Inv = HostInvoke();

									if (typeof Inv !== "function") return;

									Inv("MountainIPCInvoke", {
										method: Channel.CocoonNotify,
										params: [Method, NotifyPayload],
									}).catch(() => null);
								} catch (_e) {
									/* swallow */
								}
							};

							try {
								const Webview = WebviewView.webview;

								(typeof Webview?.onMessage === "function"
									? Webview.onMessage.bind(Webview)
									: typeof Webview?.onDidReceiveMessage ===
										  "function"
										? Webview.onDidReceiveMessage.bind(
												Webview,
											)
										: undefined)?.((Message: unknown) => {
									const Encoded =
										EncodeWebviewReceivedMessage(Message);

									Notify("webview.message", {
										buffers: Encoded.buffers,
										handle: ViewHandle,
										message: Encoded.message,
										viewId: ViewID,
									});
								});
							} catch (_e) {
								/* swallow */
							}

							try {
								WebviewView.onDidChangeVisibility?.(() => {
									Notify("webview.viewState", {
										handle: ViewHandle,
										viewId: ViewID,
										visible: !!WebviewView.visible,
									});
								});

								// Stock workbench `WebviewViewService.resolve` is
								// only invoked when the pane is being revealed -
								// `WebviewView.visible` is `true` at that moment by
								// construction. Cocoon's WebviewView shim defaults
								// `visible` to `true` so the extension's React
								// mount path (Roo, Claude, GitLens, Continue all
								// short-circuit `getHtmlContent` on a falsy
								// `view.visible`) sees the right initial value.
								// Mirror that with an explicit visible=true notify
								// so the extension-host channel agrees with both
								// ends, even on workbench builds where the
								// internal `_visible` flag flips later than the
								// resolve callback.
								Notify("webview.viewState", {
									handle: ViewHandle,
									viewId: ViewID,
									visible: true,
								});
							} catch (_e) {
								/* swallow */
							}

							try {
								WebviewView.onDispose?.(() => {
									Notify("webview.dispose", {
										handle: ViewHandle,
										viewId: ViewID,
									});

									(
										(globalThis as any)
											.__CEL_WEBVIEW_VIEWS__ satisfies
											Map<string, any> | undefined
									)?.delete(ViewID);
								});
							} catch (_e) {
								/* swallow */
							}

							// Trigger the Cocoon provider's resolveWebviewView
							// callback by dispatching a `webview.resolveView`
							// request via Mountain → Cocoon. Failure logs to
							// dev-log but doesn't surface - the workbench's
							// resolver promise must still resolve so the panel
							// pane unblocks. The round-trip is bounded by a 10 s
							// timeout that RESOLVES (never rejects): a hung
							// Cocoon request must not pin this resolver past the
							// workbench's resolve deadline and permanently fail
							// the view - the parked view repaints when the
							// extension's `sky://webview/set-html` arrives.
							try {
								const Inv = HostInvoke();

								if (typeof Inv === "function") {
									let ResolveViewTimeout: Timer | undefined;

									await Promise.race([
										Inv("MountainIPCInvoke", {
											method: Channel.CocoonRequest,
											params: [
												"webview.resolveView",
												{
													handle: ViewHandle,
													title:
														typeof WebviewView?.title ===
														"string"
															? WebviewView.title
															: ViewID,
													viewId: ViewID,
												},
											],
										}).catch(() => null),

										new Promise<void>((TimeoutResolve) => {
											ResolveViewTimeout =
												ScheduleTimeout(
													SystemClock,

													() => {
														RecordDiagnostic(
															DiagnosticEvent.BridgeServiceCallFailed,

															`resolveView timeout viewId=${ViewID} handle=${String(ViewHandle)} - resolving anyway; set-html will repaint`,

															{
																Source: "InstallWebView.ts:1742",
																Tag: "webview-bridge",
															},
														);

														TimeoutResolve();
													},

													10_000,
												);
										}),
									]);

									ResolveViewTimeout?.Cancel();
								}
							} catch (_e) {
								/* swallow */
							}
						},
					});

			if (Disposable != null) {
				WebviewViewResolverDisposables.set(ViewID, Disposable);
			}

			// Defensive: nudge the WebviewViewPane's resolution chain by
			// touching `Services.Views.openView(viewId)` if the pane is
			// already body-visible. The workbench's `WebviewViewPane.
			// activate()` is gated by `_activated` and only runs once;
			// when our register fires AFTER activation completed, the
			// `onNewResolverRegistered` listener calls `updateTreeVisibility`
			// which hits the no-op early-return. `openView` re-enters the
			// composite-show path which re-fires `onDidChangeBodyVisibility`,
			// and the workbench's `webviewViewService.resolve(...)` is
			// re-invoked - finding our just-registered resolver this
			// second pass. We only do this when the pane is already
			// visible so we don't force-open every collapsed sidebar.
			try {
				if (
					Services?.Views?.isViewVisible?.(ViewID) &&
					typeof Services?.Views?.openView === "function"
				) {
					Services.Views.openView(ViewID, false)?.catch?.(() => null);
				}
			} catch {
				/* swallow - openView is best-effort */
			}

			// One-shot post-register probe: confirm our resolver actually
			// landed in the workbench's `_resolvers` map. Bracket access
			// because `_resolvers` is a TS-private field; JS doesn't
			// enforce so this works at runtime. If `hasResolver=false` the
			// `__CEL_SERVICES__.WebviewViews` instance is divorced from
			// the one the WebviewViewPane uses (DI scope mismatch) and we
			// know the bridge is talking to the wrong service.
			if (!(globalThis as any).__CEL_REGISTER_VIEW_VERIFIED__) {
				(globalThis as any).__CEL_REGISTER_VIEW_VERIFIED__ = true;

				try {
					const Resolvers = Services.WebviewViews?._resolvers;

					const HasResolver =
						typeof Resolvers?.has === "function"
							? Resolvers.has(ViewID)
							: undefined;

					const AwaitingRevival =
						Services.WebviewViews?._awaitingRevival;

					const HasPending =
						typeof AwaitingRevival?.has === "function"
							? AwaitingRevival.has(ViewID)
							: undefined;

					RecordDiagnostic(
						DiagnosticEvent.BridgeServiceCallFailed,

						`registerView verified viewId=${ViewID} hasResolver=${String(HasResolver)} hasPending=${String(HasPending)} disposable=${typeof Disposable} resolversSize=${Resolvers?.size} awaitingSize=${AwaitingRevival?.size}`,

						{
							Source: "InstallWebView.ts:1819",
							Tag: "webview-bridge",
						},
					);
				} catch (ProbeError) {
					try {
						RecordDiagnostic(
							DiagnosticEvent.BridgeServiceCallFailed,

							`registerView probe-failed viewId=${ViewID} message=${String((ProbeError as any)?.message ?? ProbeError).slice(0, 200)}`,

							{
								Source: "InstallWebView.ts:1826",
								Tag: "webview-bridge",
							},
						);
					} catch {
						/* invoke may be unavailable mid-teardown */
					}
				}
			}
		} catch (RegisterError) {
			// The typed registration broker owns duplicate refusal; a throw
			// from the workbench service is a service failure, so release the
			// accepted key and report the error for triage.
			GlobalProviderRegistrationBroker.ReleaseWebview(ViewID);

			try {
				const Message =
					(RegisterError as any)?.message ?? String(RegisterError);

				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					`registerView error viewId=${ViewID} message=${String(Message).slice(0, 200)}`,

					{
						Source: "InstallWebView.ts:1846",
						Tag: "webview-bridge",
					},
				);
			} catch {
				/* invoke may be unavailable mid-teardown */
			}
		}
	});

	await Register(SkyEvent.WebviewUnregisterView, (Payload: any) => {
		const Args = Array.isArray(Payload?.args) ? Payload.args : [];

		const HandleArg = Args[0] ?? Payload?.handle;

		const Handle =
			HandleArg != null && typeof HandleArg !== "object"
				? HandleArg
				: undefined;

		const ViewID: string = String(
			Payload?.viewId ??
				Payload?.viewType ??
				(typeof Args[1] === "string" ? Args[1] : ""),
		);

		if (ViewID) {
			WebviewViewResolvers.delete(ViewID);

			GlobalProviderRegistrationBroker.ReleaseWebview(ViewID);

			try {
				WebviewViewResolverDisposables.get(ViewID)?.dispose?.();
			} catch {
				/* swallow */
			}

			WebviewViewResolverDisposables.delete(ViewID);

			try {
				(globalThis as any).__CEL_WEBVIEW_VIEWS__?.delete?.(ViewID);
			} catch {
				/* swallow */
			}

			PendingWebViewHTML.delete(ViewID);
		}

		if (Handle != null && Handle !== "") {
			try {
				(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__?.delete?.(
					Handle,
				);
			} catch {
				/* swallow */
			}
		}

		Relay("cel:webview:unregisterView", {
			handle: Handle,
			payload: Payload,
			viewId: ViewID,
		});
	});

	// ---- Webview reveal ----
	// `webview.reveal` - extension called `panel.reveal(viewColumn, preserveFocus)`.
	// Bring the webview panel into view via the parked WebviewInput or view service.
	await Register(SkyEvent.WebviewReveal, (Payload: any) => {
		Relay("cel:webview:reveal", Payload);

		const Handle: string | number =
			Payload?.handle ?? Payload?.viewId ?? Payload?.args?.[0] ?? "";

		const ViewID: string = String(Payload?.viewId ?? "");

		const PreserveFocus: boolean = !!(Payload?.preserveFocus ?? false);

		const ShowGroup = ResolveShowGroup(Payload?.viewColumn);

		if (Handle !== "") RetryPendingWebViewCreate(Handle);

		try {
			const Services: any = ReadCelService();

			if (ViewID && Services?.Views) {
				Services.Views.openView?.(ViewID, !PreserveFocus);
			} else {
				const Entry = (
					(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ as
						Map<string | number, any> | undefined satisfies
						Map<string | number, any> | undefined
				)?.get(Handle);

				if (Entry?.input) {
					// Panel: bring the editor tab into view through the
					// workbench's own webview service (falling back to the
					// editor service when the service is unavailable).
					if (
						typeof Services?.WebviewPanels?.revealWebview ===
						"function"
					) {
						Services.WebviewPanels.revealWebview(
							Entry.input,

							ShowGroup,

							PreserveFocus,
						);
					} else if (
						typeof Services?.Editor?.openEditor === "function"
					) {
						void Services.Editor.openEditor(
							Entry.input,

							{
								preserveFocus: PreserveFocus,
							},

							ShowGroup,
						);
					}
				} else if (typeof Entry?.show === "function") {
					// Webview view: `$show(handle, preserveFocus)` and the
					// Cocoon reveal path share this shape.
					Entry.show(PreserveFocus);
				} else {
					const Webview = Entry?.webview ?? Entry;

					if (typeof Webview?.focus === "function" && !PreserveFocus)
						Webview.focus();
				}
			}
		} catch {
			/* non-fatal */
		}
	});

	// ---- Webview dispose ----
	// Mountain emits `sky://webview/dispose` from DisposeWebviewPanel.rs,
	// WebviewDispose.rs, and the WebviewDispose gRPC notification when an
	// extension calls `panel.dispose()`. Drop the handle registry entry and
	// pending HTML so stale DOM nodes and cached HTML do not accumulate.
	await Register(SkyEvent.WebviewDispose, (Payload: any) => {
		const PanelID = Payload?.panelID ?? Payload?.handle ?? "";

		Relay("cel:webview:dispose", { panelID: PanelID });

		if (PanelID === "") return;

		// Mountain's emitters carry the handle as either a number or a
		// string depending on the dispatch path, and the registries were
		// keyed with whatever shape `sky://webview/create` / the
		// register-view resolver saw - try every coercion.
		const HandleKeys: Array<string | number> = [PanelID, String(PanelID)];

		if (Number.isFinite(Number(PanelID))) {
			HandleKeys.push(Number(PanelID));
		}

		try {
			const HandleRegistry: Map<string | number, any> | undefined = (
				globalThis as any
			).__CEL_WEBVIEW_VIEWS_BY_HANDLE__;

			for (const Key of HandleKeys) {
				const Entry = HandleRegistry?.get(Key);

				// Extension called `panel.dispose()`: close the workbench tab
				// as well as dropping the bridge entry. Views are owned by the
				// workbench pane, so only a panel input is disposed here.
				if (Entry?.input && typeof Entry.input.dispose === "function") {
					try {
						Entry.input.dispose();
					} catch {
						/* swallow */
					}
				}

				HandleRegistry?.delete(Key);
			}
		} catch {
			/* non-fatal */
		}

		// Drop the parked HTML for the disposed webview so it doesn't
		// accumulate for the rest of the session. The by-viewId cache is
		// not keyed by handle - reverse-look the viewId up through the
		// resolver registry (the dispose payload itself carries no
		// viewId on the panel path).
		try {
			for (const Key of HandleKeys) {
				PendingWebViewHTMLByHandle.delete(Key);

				PendingWebViewCreates.delete(Key);
			}

			const ViewID = String(Payload?.viewId ?? "");

			if (ViewID) {
				PendingWebViewHTML.delete(ViewID);
			}

			for (const [
				ResolverViewID,

				ResolverHandle,
			] of WebviewViewResolvers) {
				if (ResolverHandle === Number(PanelID)) {
					PendingWebViewHTML.delete(ResolverViewID);
				}
			}
		} catch {
			/* non-fatal */
		}
	});

	// ---- Custom editors ----
	// Mountain emits `sky://webview/registerCustomEditor` with payload
	// `{ method: "webview.registerCustomEditor", handle: <number>,
	//    args: [Handle, ViewType, Options] }` from
	// `Track/Effect/CreateEffectForRequest/Webview/CreateEffect.rs`. We fan out
	// the CustomEvent for any Sky-side observer, register the viewType
	// capabilities with `ICustomEditorService` so the "Open With..." menu
	// surfaces it, and also register matching globs with
	// `IEditorResolverService` as a fallback. Save/revert/undo/redo travel
	// through the `webview.customEditor.*` effects (see
	// `CreateCustomEditorModel` above); outline/navigation use the mapped
	// Cocoon reverse routes once the input resolves.
	/** Registered custom-editor capability disposables keyed by viewType. */
	const CustomEditorCapabilityHandles = new Map<string, any>();

	/** Registered custom-editor webview resolver disposables keyed by viewType. */
	const CustomEditorResolvers = new Map<string, any>();

	/** Monotonic suffix for custom-editor panel handles minted by Sky. */
	// ---- Custom-editor working-copy bridge ----
	// The workbench's `CustomEditorInput` expects an `ICustomEditorModel` in
	// `ICustomEditorService.models`: save, revert, undo/redo and the dirty
	// indicator all go through it. Sky owns the webview panel, so it registers
	// a lightweight model whose operations forward to Mountain's
	// `webview.customEditor.*` effects (which update Mountain's
	// `CustomEditorProvider` state and proxy to Cocoon). Edits reported by the
	// extension host (`sky://editor/apply-text-edits` mirrored to
	// `cel:editor:applyEdits`) are pushed as undo/redo elements, mirroring
	// vanilla `MainThreadCustomEditorModel.pushEdit`.
	/** Live custom-editor models keyed by `<resource>@@@<viewType>`. */
	const CustomEditorModels = new Map<string, any>();

	/**
	 * Live outline/navigation surfaces keyed by the same
	 * `<resource>@@@<viewType>` model key. A document can have more than one
	 * editor (`supportsMultipleEditorsPerDocument`), so each key holds a set of
	 * per-handle surfaces that all receive Mountain's outline/selection
	 * snapshots.
	 */
	const CustomEditorSurfaces = new Map<string, Set<any>>();

	/** Builds the model-manager key for one custom editor document. */
	const CustomEditorModelKey = (
		ResourceURI: string,

		ViewType: string,
	): string => `${ResourceURI}@@@${ViewType}`;

	/** Registers one live outline/navigation surface for a custom-editor document. */
	const RegisterCustomEditorSurface = (
		ResourceURI: string,

		ViewType: string,

		Surface: any,
	): void => {
		const Key = CustomEditorModelKey(ResourceURI, ViewType);

		const SurfaceSet = CustomEditorSurfaces.get(Key) ?? new Set<any>();

		SurfaceSet.add(Surface);

		CustomEditorSurfaces.set(Key, SurfaceSet);
	};

	/** Drops one live outline/navigation surface from the fan-out registry. */
	const UnregisterCustomEditorSurface = (
		ResourceURI: string,

		ViewType: string,

		Surface: any,
	): void => {
		const Key = CustomEditorModelKey(ResourceURI, ViewType);

		const SurfaceSet = CustomEditorSurfaces.get(Key);

		if (!SurfaceSet) return;

		SurfaceSet.delete(Surface);

		if (SurfaceSet.size === 0) CustomEditorSurfaces.delete(Key);
	};

	/**
	 * Fans one Mountain outline/selection snapshot (`sky://editor/apply-text-edits`
	 * mirrored to `cel:editor:applyEdits`) out to every live workbench surface
	 * for the document.
	 */
	const ApplyCustomEditorSurfaceSnapshot = (
		Key: string,

		Detail: any,
	): void => {
		const SurfaceSet = CustomEditorSurfaces.get(Key);

		if (!SurfaceSet) return;

		for (const Surface of [...SurfaceSet]) {
			try {
				if (
					Detail?.outline &&
					typeof Detail.outline === "object" &&
					Surface?.outline
				) {
					Surface.outline.update(
						Detail.outline.version,

						Detail.outline.symbols,

						Detail.outline.active,
					);
				}

				if (Detail?.selection !== undefined && Surface?.navigation) {
					Surface.navigation.updateSelection(Detail.selection);
				}
			} catch {
				/* a broken surface must not break the working-copy model */
			}
		}
	};

	/**
	 * Builds a workbench-compatible `CustomEditorOutline` for one custom editor
	 * (the shape `customEditorOutline.js` consumes: `symbols`, `allSymbols`,
	 * `activeSymbol`, `onDidChange`, `revealSymbol`, `dispose`). The workbench
	 * `CustomEditorOutlineCreator` matches `CustomEditorInput && input.outline`
	 * and builds the Outline view, breadcrumbs and Go to Symbol model from it.
	 */
	const CreateCustomEditorOutline = (
		Handle: string | number,

		ViewType: string,
	): any => {
		const Listeners = new Set<(Event: any) => void>();

		/** Flattens the symbol tree in document order (ids are preorder indices). */
		const Flatten = (Level: any): any[] =>
			Array.isArray(Level)
				? Level.flatMap((Symbol: any) => [
						Symbol,

						...Flatten(Symbol?.children ?? []),
					])
				: [];

		let Version = 0;

		const Outline: any = {
			activeSymbol: undefined,

			allSymbols: [],

			dispose: () => {
				Listeners.clear();
			},

			onDidChange: (Listener: (Event: any) => void) => {
				Listeners.add(Listener);

				return {
					dispose: () => {
						Listeners.delete(Listener);
					},
				};
			},

			revealSymbol: async (
				Symbol: any,

				PreserveFocus: boolean,

				BeforeReveal?: () => void,
			) => {
				// Ignore symbols of an earlier version (e.g. a picker that was
				// open when the outline changed), mirroring upstream.
				if (!Outline.allSymbols.includes(Symbol)) return;

				try {
					BeforeReveal?.();
				} catch {
					/* focus failure must not block reveal */
				}

				await MountainEffect(
					"webview.customEditor.revealSymbol",

					{
						handle: Handle,

						preserveFocus: !!PreserveFocus,

						symbol: Symbol?.id,

						version: Version,

						viewType: ViewType,
					},
				);
			},

			symbols: [],

			update: (NextVersion: number, Symbols: any, Active: any) => {
				if (Symbols) {
					Version =
						typeof NextVersion === "number" ? NextVersion : Version;

					Outline.symbols = Array.isArray(Symbols) ? Symbols : [];

					Outline.allSymbols = Flatten(Outline.symbols);
				}

				const ActiveID =
					typeof Active === "number" ? Active : Number(Active);

				Outline.activeSymbol = Outline.allSymbols.find(
					(Symbol: any) => Symbol?.id === ActiveID,
				);

				for (const Listener of [...Listeners]) {
					try {
						Listener(
							Symbols ? {} : { affectOnlyActiveElement: true },
						);
					} catch {
						/* a listener failure must not break the outline */
					}
				}
			},
		};

		return Outline;
	};

	/**
	 * Builds a workbench-compatible `ICustomTextEditorNavigation` for one custom
	 * text editor (the shape `CustomEditorInput.navigation` consumes:
	 * `selection`, `onDidChangeSelection`, `onDidDispose`, `revealRange`,
	 * `captureViewState`, `dispose`). Each operation is forwarded through
	 * Mountain's `webview.customEditor.*` effects, which proxy the ext-host
	 * reverse routes and record the navigation state; the ext host owns the
	 * extension's navigation controller.
	 */
	const CreateCustomTextEditorNavigation = (
		Handle: string | number,

		ViewType: string,

		Input: any,

		InitialSelection: any,
	): any => {
		const SelectionListeners = new Set<() => void>();

		const DisposeListeners = new Set<() => void>();

		const States = new Set<number>();

		let NextState = 0;

		let Selection = InitialSelection;

		let Disposed = false;

		return {
			captureViewState: () => {
				if (Disposed) return { dispose: () => {} };

				const StateID = NextState;

				NextState += 1;

				States.add(StateID);

				void MountainEffect(
					"webview.customEditor.captureViewState",

					{
						handle: Handle,

						stateID: StateID,

						viewType: ViewType,
					},
				).then((Captured: any) => {
					// `MountainEffect` resolves `undefined` when the effect failed
					// (the controller is gone or the request failed): drop the
					// state and release it like upstream's catch arm so a later
					// dispose does not ask to restore nothing.
					if (Captured === undefined && !Disposed) {
						States.delete(StateID);

						void MountainEffect(
							"webview.customEditor.releaseViewState",

							{
								handle: Handle,

								stateID: StateID,

								viewType: ViewType,
							},
						);
					}
				});

				return {
					dispose: () => {
						if (!States.delete(StateID) || Disposed) return;

						void MountainEffect(
							"webview.customEditor.restoreViewState",

							{
								handle: Handle,

								stateID: StateID,

								viewType: ViewType,
							},
						);
					},
				};
			},

			dispose: () => {
				if (Disposed) return;

				Disposed = true;

				States.clear();

				void MountainEffect("webview.customEditor.disposeNavigation", {
					handle: Handle,

					viewType: ViewType,
				});

				for (const Listener of [...DisposeListeners]) {
					try {
						Listener();
					} catch {
						/* a listener failure must not break disposal */
					}
				}

				SelectionListeners.clear();

				DisposeListeners.clear();
			},

			get selection() {
				return Selection;
			},

			onDidChangeSelection: (Listener: () => void) => {
				SelectionListeners.add(Listener);

				return {
					dispose: () => {
						SelectionListeners.delete(Listener);
					},
				};
			},

			onDidDispose: (Listener: () => void) => {
				DisposeListeners.add(Listener);

				return {
					dispose: () => {
						DisposeListeners.delete(Listener);
					},
				};
			},

			revealRange: async (
				Range: any,

				NextSelection: any,

				PreserveFocus: boolean,

				Token?: any,
			) => {
				if (Disposed || Token?.isCancellationRequested) return;

				if (NextSelection) {
					for (const StateID of [...States]) {
						States.delete(StateID);

						void MountainEffect(
							"webview.customEditor.releaseViewState",

							{
								handle: Handle,

								stateID: StateID,

								viewType: ViewType,
							},
						);
					}
				}

				await MountainEffect(
					"webview.customEditor.revealRange",

					{
						handle: Handle,

						preserveFocus: !!PreserveFocus,

						range: Range,

						selection: NextSelection,

						viewType: ViewType,
					},
				);

				if (
					!PreserveFocus &&
					!Disposed &&
					!Token?.isCancellationRequested
				) {
					try {
						(Input?.group !== undefined
							? ReadCelService(
									CelServiceKey.EditorGroups,
								)?.getGroup?.(Input.group)
							: undefined
						)?.focus?.();
					} catch {
						/* focus is best-effort */
					}
				}
			},

			updateSelection: (Next: any) => {
				if (Disposed) return;

				Selection = Next;

				for (const Listener of [...SelectionListeners]) {
					try {
						Listener();
					} catch {
						/* a listener failure must not break selection updates */
					}
				}
			},
		} satisfies any;
	};

	/** Creates and registers one working-copy model for a resolved custom editor. */
	const CreateCustomEditorModel = (
		Resource: any,

		ResourceURI: string,

		ViewType: string,

		Editable: boolean,

		BackupID: string | null,

		Input?: any,
	): any => {
		const DirtyListeners = new Set<() => void>();

		const ReadonlyListeners = new Set<() => void>();

		const OrphanedListeners = new Set<() => void>();

		const ContentListeners = new Set<(Event?: any) => void>();

		const SaveListeners = new Set<(Event?: any) => void>();

		const Record: any = {
			BackupID,

			CurrentEditIndex: -1,

			Disposed: false,

			Dirty: false,

			Editable,

			Edits: [] as number[],

			FromBackup: Boolean(BackupID),

			HotExit: "Allowed",

			Resource,

			ResourceURI,

			SavePoint: -1,

			ViewType,
		};

		const Fire = (Listeners: Set<() => void>): void => {
			for (const Listener of [...Listeners]) {
				try {
					Listener();
				} catch {
					/* a listener failure must not break the model */
				}
			}
		};

		const FireEvent = (
			Listeners: Set<(Event?: any) => void>,

			Event?: any,
		): void => {
			for (const Listener of [...Listeners]) {
				try {
					Listener(Event);
				} catch {
					/* a listener failure must not break the model */
				}
			}
		};

		/** Whether a custom-document backup request is in flight for this model. */
		let BackupInFlight = false;

		/** Whether another backup was requested while one was in flight. */
		let BackupQueued = false;

		/** Whether the workbench `WorkingCopyBackupTracker` owns backup scheduling. */
		let TrackerOwnsBackups = false;

		/** Disposable returned by `IWorkingCopyService.registerWorkingCopy`. */
		let WorkingCopyRegistration: any;

		/**
		 * Takes one custom-document backup through Mountain's
		 * `webview.customEditor.backup` effect (which proxies the ext-host
		 * `$backup` and records the returned id in `CustomEditorProvider`) and
		 * records the returned id on this model.
		 */
		const RequestBackup = async (): Promise<string | undefined> => {
			if (!Record.Editable || Record.Disposed) return undefined;

			Record.HotExit = "Pending";

			const Reply = await MountainEffect("webview.customEditor.backup", {
				resource: Record.ResourceURI,

				viewType: Record.ViewType,
			});

			if (Record.Disposed) return undefined;

			const BackupID =
				typeof Reply === "string"
					? Reply
					: typeof Reply?.backupId === "string"
						? Reply.backupId
						: undefined;

			if (BackupID) {
				Record.BackupID = BackupID;

				Record.HotExit = "Allowed";
			} else {
				Record.HotExit = "NotAllowed";
			}

			return BackupID;
		};

		/**
		 * Fallback backup scheduler used only when the workbench
		 * `IWorkingCopyService` is unavailable: the stock
		 * `WorkingCopyBackupTracker` owns scheduling whenever the model is
		 * registered as an `IWorkingCopy`. An edit arriving while a backup is in
		 * flight queues exactly one follow-up backup.
		 */
		const ScheduleBackup = (): void => {
			if (TrackerOwnsBackups) return;

			if (!Record.Editable || Record.Disposed) return;

			if (BackupInFlight) {
				BackupQueued = true;

				return;
			}

			BackupInFlight = true;

			void RequestBackup().finally(() => {
				BackupInFlight = false;

				if (BackupQueued && !Record.Disposed) {
					BackupQueued = false;

					ScheduleBackup();
				}
			});
		};

		const SetDirty = (Next: boolean, ClearFromBackup = false): void => {
			const Was = Record.Dirty || Record.FromBackup;

			if (ClearFromBackup) Record.FromBackup = false;

			Record.Dirty = Next;

			if (Next) {
				FireEvent(ContentListeners);

				ScheduleBackup();
			}

			if (Was !== (Record.Dirty || Record.FromBackup)) {
				Fire(DirtyListeners);
			}
		};

		const ResetEdits = (): void => {
			Record.Edits.length = 0;

			Record.CurrentEditIndex = -1;

			Record.SavePoint = -1;
		};

		/** Builds the `vscode-custom-editor:` working-copy resource the workbench backup handler expects. */
		const WorkingCopyResource = (() => {
			const Authority = ViewType.replace(/[^a-z0-9\-_]/gi, "-").toLowerCase();

			let Encoded = ResourceURI;

			try {
				const Bytes =
					typeof TextEncoder === "function"
						? new TextEncoder().encode(ResourceURI)
						: Uint8Array.from(ResourceURI, (Char) =>
								Char.charCodeAt(0),
							);

				Encoded = EncodeBytesBase64(Bytes);
			} catch {
				/* keep the raw URI when no byte encoder exists */
			}

			let Components: any = undefined;

			try {
				if (typeof Resource?.toJSON === "function") {
					Components = Resource.toJSON();
				} else {
					const URI = ReadCelService(CelServiceKey.URI);

					const Parsed = URI?.parse?.(ResourceURI);

					if (typeof Parsed?.toJSON === "function") {
						Components = Parsed.toJSON();
					}
				}
			} catch {
				/* fall through to the minimal components */
			}

			if (!Components) {
				Components = {
					authority: "",
					fragment: "",
					path: ResourceURI,
					query: "",
					scheme: "file",
				};
			}

			const Descriptor = {
				authority: Authority,
				fragment: "",
				path: `/${Encoded}`,
				query: JSON.stringify(Components),
				scheme: "vscode-custom-editor",
			};

			try {
				const URI = ReadCelService(CelServiceKey.URI);

				if (URI && typeof URI.from === "function") {
					return URI.from(Descriptor);
				}
			} catch {
				/* fall through to the plain components */
			}

			return Descriptor;
		})();

		/** Builds the `CustomDocumentBackupData` meta the workbench backup service persists. */
		const BuildBackupMeta = (BackupID: string | undefined): any => {
			let Components: any = undefined;

			try {
				Components =
					typeof WorkingCopyResource?.toJSON === "function"
						? WorkingCopyResource.toJSON()
						: undefined;

				if (Components && typeof Components.query === "string") {
					Components = JSON.parse(Components.query);
				}
			} catch {
				Components = undefined;
			}

			if (!Components) {
				Components = {
					authority: "",
					fragment: "",
					path: Record.ResourceURI,
					query: "",
					scheme: "file",
				};
			}

			const Webview = Input?.webview;

			return {
				backupId: BackupID ?? "",

				customTitle:
					typeof Input?.getTitle === "function"
						? Input.getTitle()
						: undefined,

				editorResource: Components,

				extension: undefined,

				iconPath: Input?.iconPath,

				viewType: Record.ViewType,

				webview: {
					options: Webview?.options ?? {},

					origin: Webview?.origin,

					state: Webview?.state,
				},
			};
		};

		const Model: any = {
			get backupId() {
				return Record.BackupID ?? undefined;
			},

			backup: async (_Token?: any) => {
				const BackupID = await RequestBackup();

				return { meta: BuildBackupMeta(BackupID) };
			},

			capabilities: 0,

			get name() {
				const Parts = Record.ResourceURI.split("/").filter(Boolean);

				return Parts[Parts.length - 1] ?? Record.ResourceURI;
			},

			onDidChangeContent: (Listener: (Event?: any) => void) => {
				ContentListeners.add(Listener);

				return {
					dispose: () => {
						ContentListeners.delete(Listener);
					},
				};
			},

			onDidSave: (Listener: (Event?: any) => void) => {
				SaveListeners.add(Listener);

				return {
					dispose: () => {
						SaveListeners.delete(Listener);
					},
				};
			},

			save: async (_Options?: any) => {
				const Target = await Model.saveCustomEditor();

				return !!Target;
			},

			typeId: "",

			get canHotExit() {
				return (
					typeof Record.BackupID === "string" &&
					Record.HotExit === "Allowed"
				);
			},

			dispose: () => {
				Record.Disposed = true;

				BackupQueued = false;

				try {
					WorkingCopyRegistration?.dispose?.();
				} catch {
					/* already unregistered */
				}

				DirtyListeners.clear();

				ContentListeners.clear();

				SaveListeners.clear();

				ReadonlyListeners.clear();

				OrphanedListeners.clear();

				CustomEditorModels.delete(
					CustomEditorModelKey(
						Record.ResourceURI,

						Record.ViewType,
					),
				);
			},

			isDirty: () => Record.Dirty || Record.FromBackup,

			isOrphaned: () => false,

			isReadonly: () => !Record.Editable,

			onDidChangeDirty: (Listener: () => void) => {
				DirtyListeners.add(Listener);

				return {
					dispose: () => {
						DirtyListeners.delete(Listener);
					},
				};
			},

			onDidChangeOrphaned: (Listener: () => void) => {
				OrphanedListeners.add(Listener);

				return {
					dispose: () => {
						OrphanedListeners.delete(Listener);
					},
				};
			},

			onDidChangeReadonly: (Listener: () => void) => {
				ReadonlyListeners.add(Listener);

				return {
					dispose: () => {
						ReadonlyListeners.delete(Listener);
					},
				};
			},

			get resource() {
				return WorkingCopyResource;
			},

			revert: async (Options?: any) => {
				if (!Options?.soft) {
					if (
						(await MountainEffect(
							"webview.customEditor.revert",

							{
								resource: Record.ResourceURI,

								viewType: Record.ViewType,
							},
						)) === undefined
					)
						return;
				}

				ResetEdits();

				FireEvent(ContentListeners);

				SetDirty(false, true);
			},

			saveCustomEditor: async () => {
				if (
					(await MountainEffect(
						"webview.customEditor.save",

						{
							resource: Record.ResourceURI,

							viewType: Record.ViewType,
						},
					)) === undefined
				)
					return undefined;

				Record.SavePoint = Record.CurrentEditIndex;

				SetDirty(false, true);

				FireEvent(SaveListeners, {});

				return Record.Resource;
			},

			saveCustomEditorAs: async (_Source: any, Target: any) => {
				const TargetURI =
					typeof Target?.toString === "function"
						? Target.toString()
						: String(Target ?? "");

				if (!TargetURI) return false;

				if (
					(await MountainEffect(
						"webview.customEditor.saveAs",

						{
							resource: Record.ResourceURI,

							target: TargetURI,

							viewType: Record.ViewType,
						},
					)) === undefined
				)
					return false;

				Record.SavePoint = Record.CurrentEditIndex;

				SetDirty(false, true);

				FireEvent(SaveListeners, {});

				return true;
			},

			get viewType() {
				return Record.ViewType;
			},
		};

		/** Pushes one edit id and publishes its undo/redo element. */
		const PushEdit = (EditID: number, Label: string): void => {
			const Removed = Record.Edits.splice(
				Record.CurrentEditIndex + 1,

				Record.Edits.length - Record.CurrentEditIndex,

				EditID,
			);

			if (Removed.length > 0) {
				void MountainEffect("webview.customEditor.disposeEdits", {
					editIDs: Removed,

					resource: Record.ResourceURI,

					viewType: Record.ViewType,
				});
			}

			Record.CurrentEditIndex = Record.Edits.length - 1;

			SetDirty(true);

			const UndoRedo = ReadCelService(CelServiceKey.UndoRedo);

			if (typeof UndoRedo?.pushElement !== "function") return;

			try {
				UndoRedo.pushElement({
					code: "undoredo.customEditorEdit",

					label: Label || "Edit",

					redo: async () => {
						if (Record.CurrentEditIndex >= Record.Edits.length - 1)
							return;

						const Redone =
							Record.Edits[Record.CurrentEditIndex + 1];

						Record.CurrentEditIndex += 1;

						SetDirty(Record.CurrentEditIndex !== Record.SavePoint);

						await MountainEffect("webview.customEditor.redo", {
							editID: Redone,

							isDirty: Record.Dirty,

							resource: Record.ResourceURI,

							viewType: Record.ViewType,
						});
					},

					resource: Record.Resource,

					type: 0,

					undo: async () => {
						if (Record.CurrentEditIndex < 0) return;

						const Undone = Record.Edits[Record.CurrentEditIndex];

						Record.CurrentEditIndex -= 1;

						SetDirty(Record.CurrentEditIndex !== Record.SavePoint);

						await MountainEffect("webview.customEditor.undo", {
							editID: Undone,

							isDirty: Record.Dirty,

							resource: Record.ResourceURI,

							viewType: Record.ViewType,
						});
					},
				});
			} catch {
				/* undo service unavailable or rejected the element */
			}
		};

		/** Mirrors Mountain's custom-editor state into the local model. */
		const OnApplyEdits = (Event: Event): void => {
			const Detail: any = (Event as CustomEvent).detail;

			if (
				!Detail ||
				Detail.viewType !== Record.ViewType ||
				String(Detail.uri) !== Record.ResourceURI
			) {
				return;
			}

			// Outline and selection snapshots share the
			// `sky://editor/apply-text-edits` mirror with edit/save phases.
			// Fan them to the workbench outline/navigation surfaces before the
			// phase handling below (which returns early for edit phases).
			ApplyCustomEditorSurfaceSnapshot(
				CustomEditorModelKey(Record.ResourceURI, Record.ViewType),

				Detail,
			);

			const Phase = String(Detail.phase ?? "");

			if (Phase === "Edited") {
				if (typeof Detail.editID === "number" && Detail.editID >= 0) {
					PushEdit(Detail.editID, String(Detail.label ?? ""));
				} else {
					SetDirty(true);
				}

				return;
			}

			if (Phase === "Saved") {
				Record.SavePoint = Record.CurrentEditIndex;

				SetDirty(false, true);

				FireEvent(SaveListeners, {});

				return;
			}

			if (Phase === "Reverted") {
				ResetEdits();

				SetDirty(false, true);

				return;
			}

			if (Phase === "Undone" || Phase === "Redone") {
				SetDirty(Boolean(Detail.dirty));

				return;
			}

			if (Phase === "Disposed") {
				Model.dispose();
			}
		};

		try {
			document.addEventListener("cel:editor:applyEdits", OnApplyEdits);

			const PreviousDispose = Model.dispose;

			Model.dispose = () => {
				try {
					document.removeEventListener(
						"cel:editor:applyEdits",

						OnApplyEdits,
					);
				} catch {
					/* non-DOM host */
				}

				PreviousDispose();
			};
		} catch {
			/* non-DOM host */
		}

		// Register the model as a workbench `IWorkingCopy` when the service is
		// exposed so the stock `WorkingCopyBackupTracker` owns backup
		// scheduling/shutdown flush and `IWorkingCopyBackupService` persists
		// the `CustomDocumentBackupData` meta; without the service the
		// model-side `ScheduleBackup` fallback stays the single scheduler.
		const WorkingCopyService = ReadCelService(CelServiceKey.WorkingCopy);

		if (
			Record.Editable &&
			typeof WorkingCopyService?.registerWorkingCopy === "function"
		) {
			try {
				WorkingCopyRegistration = WorkingCopyService.registerWorkingCopy(
					Model,
				);

				TrackerOwnsBackups = Boolean(WorkingCopyRegistration);
			} catch {
				/* already registered for this resource/typeId */
			}
		}

		CustomEditorModels.set(
			CustomEditorModelKey(ResourceURI, ViewType),

			Model,
		);

		(globalThis as any).__CEL_CUSTOM_EDITOR_MODELS__ = CustomEditorModels;

		// A document restored from a backup is dirty until saved or reverted;
		// take a fresh backup so the hot-exit id reflects the restored state
		// (a no-op when the workbench tracker already owns scheduling).
		if (Record.FromBackup) ScheduleBackup();

		return Model;
	};

	await Register(SkyEvent.WebviewRegisterCustomEditor, (Payload: any) => {
		Relay("cel:webview:registerCustomEditor", Payload);

		if (SkyWebViewAdapter.NativeExtensionHostOwns()) return;

		try {
			const Services: any = ReadCelService();

			if (!Services?.CustomEditor?.registerCustomEditorCapabilities)
				return;

			// Resolve viewType from either payload format defensively.
			// New (named-key): { viewType, options, selector, handle }
			// Old (positional): { args: [handle, viewType, options, ...] }
			// The old code read ONLY Args[1], which was always "" after Cocoon
			// switched to named-key payloads, silently skipping registration.
			const Args: unknown[] = Array.isArray(Payload?.args)
				? Payload.args
				: [];

			const ViewType: string = String(
				Payload?.viewType ??
					(typeof Args[1] === "string" && Args[1].length > 0
						? Args[1]
						: undefined) ??
					"",
			);

			// Options: prefer named-key payload.options, fall back to Args[2].
			const Options: Record<string, unknown> =
				Payload?.options !== null &&
				typeof Payload?.options === "object"
					? (Payload.options as Record<string, unknown>)
					: Args[2] !== null && typeof Args[2] === "object"
						? (Args[2] as Record<string, unknown>)
						: {};

			// Selector: glob patterns like [{ filenamePattern: "*.{png,...}" }]
			const Selector: unknown[] = Array.isArray(Payload?.selector)
				? Payload.selector
				: [];

			// Provider capabilities from `$registerCustomEditorProvider` /
			// `$registerTextEditorProvider` (Mountain forwards them as
			// `payload.capabilities` on `sky://webview/registerCustomEditor`):
			// `supportsOutline` for custom (non-text) editors and
			// `supportsNavigation` for custom text editors.
			const Capabilities: Record<string, unknown> =
				Payload?.capabilities !== null &&
				typeof Payload?.capabilities === "object"
					? (Payload.capabilities as Record<string, unknown>)
					: Args[3] !== null && typeof Args[3] === "object"
						? (Args[3] as Record<string, unknown>)
						: {};

			const SupportsOutline = Boolean(Capabilities["supportsOutline"]);

			const SupportsNavigation = Boolean(
				Capabilities["supportsNavigation"],
			);

			if (!ViewType || CustomEditorCapabilityHandles.has(ViewType))
				return;

			// Register capabilities (metadata used by VS Code's
			// CustomEditorContribution for multi-editor and lifecycle).
			const Disposable =
				Services.CustomEditor.registerCustomEditorCapabilities(
					ViewType,

					{
						supportsMultipleEditorsPerDocument: Boolean(
							Options["supportsMultipleEditorsPerDocument"],
						),
					},
				);

			if (Disposable != null) {
				CustomEditorCapabilityHandles.set(ViewType, Disposable);
			}

			// Resolve the custom-editor input through the ext host: create the
			// custom document (`$createCustomDocument`) and then resolve the
			// editor into the live workbench webview panel
			// (`$resolveCustomEditor`). This mirrors the webview resolver that
			// stock VS Code registers in `MainThreadCustomEditors` and keeps the
			// Mountain/Cocoon reverse routes in `Protocol/Reverse.ts` wired to
			// the workbench webview panel.
			const WebviewPanels = Services?.WebviewPanels;

			if (
				typeof WebviewPanels?.registerResolver === "function" &&
				!CustomEditorResolvers.has(ViewType)
			) {
				try {
					const ResolverDisposable = WebviewPanels.registerResolver({
						canResolve: (WebviewInput: any) => {
							const InputViewType = WebviewInput?.viewType;

							// A custom editor input carries a resource and is
							// not a serialized webview panel.
							return (
								(InputViewType === ViewType ||
									InputViewType ===
										`mainThreadWebview-${ViewType}`) &&
								typeof WebviewInput?.resource?.toString ===
									"function" &&
								WebviewInput?.state === undefined
							);
						},

						resolveWebview: async (WebviewInput: any) => {
							const Webview = WebviewInput?.webview;

							const Resource =
								WebviewInput?.resource ??
								WebviewInput?.modifiedResource ??
								WebviewInput?.originalResource;

							const ResourceURI =
								typeof Resource?.toString === "function"
									? Resource.toString()
									: String(Resource ?? "");

							if (!ResourceURI) return;

							const Handle =
								WebviewInput?.handle ??
								`cel-custom-${ViewType}-${MintRequestID()}`;

							const HandleRegistry: Map<string | number, any> = ((
								globalThis as any
							).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ ??= new Map());

							HandleRegistry.set(Handle, {
								input: WebviewInput,
								webview: Webview,
							});

							const BackupID = WebviewInput?.backupId ?? null;

							// Go through Mountain's custom-editor effect so its
							// `CustomEditorProvider` state records the opened
							// document and the registered provider handle. The
							// effect proxies to Cocoon's
							// `ExtHostCustomEditors$createCustomDocument`.
							const Created = await MountainEffect(
								"webview.customEditor.create",

								{
									backupId: BackupID,

									resource: ResourceURI,

									untitledDocumentData: null,

									viewType: ViewType,
								},
							);

							const Editable = Created?.editable !== false;

							const InitData = {
								active:
									Services?.Editor?.activeEditor ===
									WebviewInput,

								contentOptions: Webview?.contentOptions ?? {},

								options: Webview?.options ?? {},

								title:
									typeof WebviewInput?.getTitle === "function"
										? WebviewInput.getTitle()
										: String(
												WebviewInput?.getName?.() ??
													ViewType,
											),
							};

							let Position = 0;

							try {
								const Group = WebviewInput?.group;

								if (
									typeof Group === "number" &&
									typeof Services?.EditorGroups?.getGroups ===
										"function"
								) {
									const Groups =
										Services.EditorGroups.getGroups(2);

									if (Array.isArray(Groups)) {
										const Index = Groups.findIndex(
											(Candidate: any) =>
												Candidate?.id === Group,
										);

										if (Index >= 0) Position = Index;
									}
								}
							} catch {
								/* swallow */
							}

							// Register the working-copy model before this reviver
							// resolves: `CustomEditorInput.resolve()` calls
							// `ICustomEditorService.models.tryRetain` right after
							// `super.resolve()` returns and asserts the model
							// exists.
							const Model = CreateCustomEditorModel(
								Resource,

								ResourceURI,

								ViewType,

								Editable,

								BackupID,

								WebviewInput,
							);

							let CustomEditorModelReference: any;

							try {
								const ModelManager = (Services as any)
									?.CustomEditor?.models;

								if (typeof ModelManager?.add === "function") {
									CustomEditorModelReference =
										await ModelManager.add(
											Resource,

											ViewType,

											Promise.resolve(Model),
										);
								}
							} catch {
								/* a model already exists for this resource/viewType */
							}

							// Route resolve through Mountain so the document
							// phase/handle/initData are mirrored and the provider
							// sidecar receives the vanilla argument order.
							await MountainEffect(
								"webview.customEditor.resolve",

								{
									handle: Handle,

									initData: InitData,

									position: Position,

									resource: ResourceURI,

									viewType: ViewType,
								},
							);

							// Live outline/navigation surfaces installed on the
							// `CustomEditorInput` (cleaned up on dispose).
							let InstalledOutline: any;

							let InstalledNavigation: any;

							let OutlineSurface: any;

							let NavigationSurface: any;

							// ---- Custom-editor outline (custom editors) ----
							// The workbench's `CustomEditorOutlineCreator`
							// (`customEditorOutline.js`) matches
							// `input instanceof CustomEditorInput && !!input.outline`
							// and builds the Outline view / breadcrumbs / Go to
							// Symbol model from it. Install a compatible outline
							// before asking the extension host to resolve it so
							// symbols emitted while resolving are not lost.
							if (SupportsOutline) {
								const Outline = CreateCustomEditorOutline(
									Handle,

									ViewType,
								);

								const Surface: any = {
									handle: Handle,

									outline: Outline,

									viewType: ViewType,
								};

								InstalledOutline = Outline;

								OutlineSurface = Surface;

								try {
									WebviewInput.outline = Outline;
								} catch {
									/* input may be frozen on a host */
								}

								RegisterCustomEditorSurface(
									ResourceURI,

									ViewType,

									Surface,
								);

								void MountainEffect(
									"webview.customEditor.resolveOutline",

									{
										handle: Handle,

										resource: ResourceURI,

										viewType: ViewType,
									},
								).then((Resolved: any) => {
									if (Resolved) return;

									// The ext host refused or the effect failed
									// (provider is not a custom editor, the
									// panel is gone, or the call errored):
									// remove the outline like upstream's
									// `cleanup.dispose()` does.
									UnregisterCustomEditorSurface(
										ResourceURI,

										ViewType,

										Surface,
									);

									try {
										if (WebviewInput.outline === Outline) {
											WebviewInput.outline = undefined;
										}
									} catch {
										/* non-fatal */
									}

									if (InstalledOutline === Outline) {
										InstalledOutline = undefined;
									}

									Outline.dispose();
								});
							}

							// ---- Custom-text-editor navigation ----
							// Text custom editors get an
							// `ICustomTextEditorNavigation` on
							// `CustomEditorInput.navigation`: selection updates,
							// range reveal and view-state capture/restore travel
							// through the mapped `webview.customEditor.*` Mountain
							// effects (the ext host owns the extension's controller).
							// Skipped for custom (non-text) editors and when the
							// provider does not advertise `supportsNavigation`.
							if (SupportsNavigation) {
								const Resolved = await MountainEffect(
									"webview.customEditor.resolveNavigation",

									{
										handle: Handle,

										resource: ResourceURI,

										viewType: ViewType,
									},
								);

								if (
									Resolved !== undefined &&
									Resolved !== null &&
									!WebviewInput?.isDisposed?.()
								) {
									const Navigation =
										CreateCustomTextEditorNavigation(
											Handle,

											ViewType,

											WebviewInput,

											Resolved?.selection,
										);

									const Surface: any = {
										handle: Handle,

										navigation: Navigation,

										viewType: ViewType,
									};

									InstalledNavigation = Navigation;

									NavigationSurface = Surface;

									try {
										WebviewInput.navigation = Navigation;
									} catch {
										/* input may be frozen on a host */
									}

									RegisterCustomEditorSurface(
										ResourceURI,

										ViewType,

										Surface,
									);
								}
							}

							try {
								Webview?.onMessage?.((Message: unknown) => {
									const Encoded =
										EncodeWebviewReceivedMessage(Message);

									NotifyCocoon("webview.message", {
										buffers: Encoded.buffers,

										handle: Handle,

										message: Encoded.message,
									});
								});
							} catch {
								/* swallow */
							}

							try {
								WebviewInput?.onWillDispose?.(() => {
									NotifyCocoon("webview.dispose", {
										handle: Handle,
									});

									void MountainEffect(
										"webview.customEditor.dispose",

										{
											resource: ResourceURI,

											viewType: ViewType,
										},
									);

									try {
										CustomEditorModelReference?.dispose?.();
									} catch {
										/* already disposed */
									}

									try {
										Model?.dispose?.();
									} catch {
										/* already disposed */
									}

									try {
										InstalledOutline?.dispose?.();
									} catch {
										/* already disposed */
									}

									try {
										InstalledNavigation?.dispose?.();
									} catch {
										/* already disposed */
									}

									if (OutlineSurface) {
										UnregisterCustomEditorSurface(
											ResourceURI,

											ViewType,

											OutlineSurface,
										);
									}

									if (NavigationSurface) {
										UnregisterCustomEditorSurface(
											ResourceURI,

											ViewType,

											NavigationSurface,
										);
									}

									HandleRegistry.delete(Handle);
								});
							} catch {
								/* swallow */
							}

							try {
								const EditorService = Services?.Editor;

								if (
									EditorService &&
									typeof EditorService.onDidActiveEditorChange ===
										"function"
								) {
									const Subscription =
										EditorService.onDidActiveEditorChange(
											() => {
												const IsActive =
													EditorService.activeEditor ===
													WebviewInput;

												NotifyCocoon(
													"webview.viewState",

													{
														active: IsActive,

														handle: Handle,

														viewColumn: 1,

														visible: IsActive,
													},
												);
											},
										);

									WebviewInput?.onWillDispose?.(() => {
										try {
											Subscription?.dispose?.();
										} catch {
											/* swallow */
										}
									});
								}
							} catch {
								/* swallow */
							}
						},
					});

					if (ResolverDisposable != null) {
						CustomEditorResolvers.set(
							ViewType,

							ResolverDisposable,
						);
					}
				} catch {
					/* non-fatal: capability registration still works */
				}
			}

			// Also register with IEditorResolverService so VS Code routes
			// matching file opens to this custom editor. This is a fallback
			// for when CustomEditorContribution's manifest-based registration
			// hasn't fired yet (e.g. extension activates lazily on first open).
			// Priority is `option` so VS Code's builtin factory (from the
			// manifest contribution) takes precedence when both are registered.
			const EditorResolver = Services?.EditorResolver;

			const Priority = Services?.RegisteredEditorPriority;

			if (
				typeof EditorResolver?.registerEditor === "function" &&
				Selector.length > 0 &&
				Priority
			) {
				for (const S of Selector) {
					const GlobPattern =
						typeof S === "string"
							? S
							: typeof (S as any)?.filenamePattern === "string"
								? (S as any).filenamePattern
								: null;

					if (!GlobPattern) continue;

					try {
						EditorResolver.registerEditor(
							GlobPattern,

							{
								id: ViewType,
								label: String(
									(Options as any)["displayName"] ?? ViewType,
								),
								priority: Priority.option,
							},

							{},

							{
								// createEditorInput MUST NOT return undefined/null -
								// VS Code would crash trying to read .editor on the
								// result. We throw so the resolver falls through to
								// CustomEditorContribution's builtin factory, which
								// is tried first (higher priority) and is the
								// canonical path for custom editors. Our registration
								// here serves primarily to trigger the
								// onCustomEditor:* activation event so the extension
								// activates and registers its provider.
								createEditorInput: () => {
									throw new Error(
										`[Sky:CEL] defer-to-builtin:${ViewType}`,
									);
								},
							},
						);
					} catch {
						// Non-fatal: manifest-based registration still works.
					}
				}
			}
		} catch (Error) {
			try {
				const W = globalThis as any;

				if (import.meta.env.Trace?.includes?.("cel-customeditor")) {
					(W.console || console).warn(
						`[Sky:CEL-CustomEditor] registerCapability failed: ${
							(Error as { message?: string })?.message ??
							String(Error)
						}`,
					);
				}
			} catch {}
		}
	});

	await Register(SkyEvent.WebviewUnregisterCustomEditor, (Payload: any) => {
		Relay("cel:webview:unregisterCustomEditor", Payload);

		if (SkyWebViewAdapter.NativeExtensionHostOwns()) return;

		try {
			const Args: unknown[] = Array.isArray(Payload?.args)
				? Payload.args
				: [];

			// `$unregisterEditorProvider(viewType)` carries the view type;
			// Cocoon's `webview.unregisterCustomEditor` may carry only a
			// handle. Dispose the matching capability when the view type is
			// known and fall back to dispose-all on shutdown.
			const ViewType: string = String(
				Payload?.viewType ??
					(typeof Args[0] === "string" && Args[0].length > 0
						? Args[0]
						: undefined) ??
					"",
			);

			if (ViewType) {
				try {
					CustomEditorCapabilityHandles.get(ViewType)?.dispose?.();
				} catch {}

				CustomEditorCapabilityHandles.delete(ViewType);

				try {
					CustomEditorResolvers.get(ViewType)?.dispose?.();
				} catch {}

				CustomEditorResolvers.delete(ViewType);

				return;
			}

			for (const [, Disposable] of CustomEditorCapabilityHandles) {
				try {
					Disposable?.dispose?.();
				} catch {}
			}

			CustomEditorCapabilityHandles.clear();

			for (const [, Disposable] of CustomEditorResolvers) {
				try {
					Disposable?.dispose?.();
				} catch {}
			}

			CustomEditorResolvers.clear();
		} catch {}
	});

	// ---- Webview panel serializers ----
	// `$registerSerializer`/`$unregisterSerializer` are MainThreadWebviewPanels
	// calls from the ext host. Mountain forwards them as the kebab-case channels
	// below; registering a workbench resolver makes the restored WebviewInput
	// call back into the ext host with `webview.deserialize`.
	/** Disposables returned by `WebviewPanels.registerResolver`, keyed by view type. */
	const SerializerResolvers = new Map<string, any>();

	/** Monotonic suffix for restored panel handles. */
	await Register("sky://webview/registerSerializer", (Payload: any) => {
		Relay("cel:webview:registerSerializer", Payload);

		if (SkyWebViewAdapter.NativeExtensionHostOwns()) return;

		const ViewType = String(Payload?.viewType ?? "");

		if (!ViewType) return;

		const Accepted = GlobalProviderRegistrationBroker.ReplaceWebview(
			`serializer:${ViewType}`,

			"Sky/Bridge",
		);

		if (!Accepted.Ok) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`registerSerializer refused viewType=${ViewType} code=${Accepted.Refusal.Code} message=${Accepted.Refusal.Message}`,

				{
					Source: "InstallWebView.ts:3606",
					Tag: "webview-bridge",
				},
			);

			return;
		}

		try {
			SerializerResolvers.get(ViewType)?.dispose?.();
		} catch {
			/* swallow */
		}

		SerializerResolvers.delete(ViewType);

		try {
			const Services: any = ReadCelService();

			const WebviewPanels = Services?.WebviewPanels;

			if (
				!WebviewPanels ||
				typeof WebviewPanels.registerResolver !== "function"
			) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					`registerSerializer viewType=${ViewType} hasRegisterResolver=false`,

					{
						Source: "InstallWebView.ts:3632",
						Tag: "webview-bridge",
					},
				);

				return;
			}

			const Disposable = WebviewPanels.registerResolver({
				canResolve: (WebviewInput: any) => {
					const InputViewType = WebviewInput?.viewType;

					return (
						!(
							typeof WebviewInput?.resource?.toString ===
								"function" && WebviewInput?.state === undefined
						) &&
						(InputViewType === ViewType ||
							InputViewType === `mainThreadWebview-${ViewType}`)
					);
				},

				resolveWebview: async (WebviewInput: any) => {
					const Webview = WebviewInput?.webview;

					const RawViewType = String(WebviewInput?.viewType ?? "");

					const ExternalViewType = RawViewType.startsWith(
						"mainThreadWebview-",
					)
						? RawViewType.slice("mainThreadWebview-".length)
						: RawViewType || ViewType;

					const Handle = `cel-panel-${ExternalViewType}-${MintRequestID()}`;

					const HandleRegistry: Map<string | number, any> = ((
						globalThis as any
					).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ ??= new Map());

					HandleRegistry.set(Handle, {
						input: WebviewInput,
						webview: Webview,
					});

					try {
						Webview?.onMessage?.((Message: unknown) => {
							const Encoded =
								EncodeWebviewReceivedMessage(Message);

							NotifyCocoon("webview.message", {
								buffers: Encoded.buffers,
								handle: Handle,
								message: Encoded.message,
							});
						});
					} catch {
						/* swallow */
					}

					try {
						WebviewInput?.onWillDispose?.(() => {
							NotifyCocoon("webview.dispose", {
								handle: Handle,
							});

							HandleRegistry.delete(Handle);
						});
					} catch {
						/* swallow */
					}

					try {
						const EditorService = Services?.Editor;

						if (
							EditorService &&
							typeof EditorService.onDidActiveEditorChange ===
								"function"
						) {
							const Subscription =
								EditorService.onDidActiveEditorChange(() => {
									const IsActive =
										EditorService.activeEditor ===
										WebviewInput;

									NotifyCocoon("webview.viewState", {
										active: IsActive,

										handle: Handle,

										viewColumn: 1,

										visible: IsActive,
									});
								});

							WebviewInput?.onWillDispose?.(() => {
								try {
									Subscription?.dispose?.();
								} catch {
									/* swallow */
								}
							});
						}
					} catch {
						/* swallow */
					}

					let State: any;

					if (Webview?.state) {
						const DecodedState = DecodeBoundaryJSON(Webview.state);

						State = DecodedState.Accept
							? DecodedState.Value
							: undefined;
					}

					const Group = WebviewInput?.group;

					let Position = 0;

					if (
						typeof Group === "number" &&
						typeof Services?.EditorGroups?.getGroups === "function"
					) {
						try {
							const Groups = Services.EditorGroups.getGroups(2);

							if (Array.isArray(Groups)) {
								const Index = Groups.findIndex(
									(Candidate: any) => Candidate?.id === Group,
								);

								if (Index >= 0) Position = Index;
							}
						} catch {
							/* swallow */
						}
					}

					const Active =
						Services?.Editor?.activeEditor === WebviewInput;

					if (
						(await CocoonRequest(
							"webview.deserialize",

							{
								handle: Handle,

								initData: {
									active: Active,

									panelOptions: Webview?.options ?? {},

									state: State,

									title:
										typeof WebviewInput?.getTitle ===
										"function"
											? WebviewInput.getTitle()
											: String(
													WebviewInput?.getName?.() ??
														"",
												),

									webviewOptions:
										Webview?.contentOptions ?? {},
								},

								position: Position,

								viewType: ExternalViewType,
							},
						)) === undefined
					) {
						RecordDiagnostic(
							DiagnosticEvent.BridgeServiceCallFailed,

							`deserialize failed viewType=${ExternalViewType} handle=${Handle}`,

							{
								Source: "InstallWebView.ts:3812",
								Tag: "webview-bridge",
							},
						);

						HandleRegistry.delete(Handle);
					} else {
						NotifyCocoon("webview.viewState", {
							active: Active,

							handle: Handle,

							viewColumn: 1,

							visible: Active,
						});
					}
				},
			});

			if (Disposable != null) {
				SerializerResolvers.set(ViewType, Disposable);
			}
		} catch (Error) {
			try {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					`registerSerializer failed viewType=${ViewType} message=${
						(Error as { message?: string })?.message ??
						String(Error)
					}`,

					{
						Source: "InstallWebView.ts:3838",
						Tag: "webview-bridge",
					},
				);
			} catch {}
		}
	});

	await Register("sky://webview/unregisterSerializer", (Payload: any) => {
		Relay("cel:webview:unregisterSerializer", Payload);

		if (SkyWebViewAdapter.NativeExtensionHostOwns()) return;

		const ViewType = String(Payload?.viewType ?? "");

		if (!ViewType) return;

		GlobalProviderRegistrationBroker.ReleaseWebview(
			`serializer:${ViewType}`,
		);

		try {
			SerializerResolvers.get(ViewType)?.dispose?.();
		} catch {
			/* swallow */
		}

		SerializerResolvers.delete(ViewType);
	});
};
