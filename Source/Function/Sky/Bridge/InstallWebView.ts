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
import { CelServiceKey, ReadCelServiceValue } from "../../../../../../Services.Registry.js";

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

		const EditorGroups: any = ReadCelServiceValue<any>(CelServiceKey.EditorGroups);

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
			WebviewPanels = ReadCelServiceValue<any>(CelServiceKey.WebviewPanels);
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
			const EditorService = ReadCelServiceValue<any>(CelServiceKey.Editor);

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
			const URI = ReadCelServiceValue<any>(CelServiceKey.URI);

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
