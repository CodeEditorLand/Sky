/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks.ts: notebook lifecycle bridge from Mountain to Sky
 *
 * @module Sky/Bridge/InstallNotebooks
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: registers the three live
 *   Mountain-origin notebook lifecycle channels `sky://notebook/opened`,
 *   `sky://notebook/closed` and `sky://notebook/cell-status-bar`, relays each
 *   payload as a `cel:notebook:*` DOM `CustomEvent`, and awaits each `Register`
 *   call.
 * - Stock ownership: every `MainThreadNotebook*` row in the generated
 *   `MainThreadProtocol.ts` is `StockRenderer` (`RawRelay=true`,
 *   `MountainForward=false`), and Mountain's `MainThread` ownership gate
 *   refuses forwarding before dispatch. Under native extension-host RPC
 *   (`IsNativeExtensionHostRPC()` true) stock `MainThreadNotebookDocuments`,
 *   `MainThreadNotebookEditors`, `MainThreadNotebookKernels`,
 *   `MainThreadNotebookRenderers` and `MainThreadNotebooks` are the single
 *   owner of ext-host notebook flows (open/create/save/show, serializer and
 *   cell-status-bar registration, versioned model changes including output
 *   events, editor selection/view-column properties, kernel registration,
 *   selection and execution, renderer messages). This installer yields to
 *   them: it registers no ext-host relay, no kernel mirror and no workbench
 *   model listener under native RPC.
 * - `MUST` relay `sky://notebook/opened` as `cel:notebook:opened`,
 *   `sky://notebook/closed` as `cel:notebook:closed` and
 *   `sky://notebook/cell-status-bar` as `cel:notebook:cell-status-bar` so
 *   Sky-side views can mirror document, close and per-cell status-bar state.
 * - `MUST` drive the workbench notebook services exposed on
 *   `__CEL_SERVICES__` (`Notebook`/`NotebookService` = `INotebookService`,
 *   `NotebookEditor`/`NotebookEditorService` = `INotebookEditorService`): on
 *   `sky://notebook/opened` (and on `cel:services-ready` for notebooks opened
 *   before the services bag was populated) it resolves the live notebook text
 *   model and matching editor ids and dispatches `cel:notebook:bound` with
 *   `{ uri, viewType, model, editorIDs }`. `INotebookEditor`
 *   `onDidChangeSelection`/`onDidChangeVisibleRanges` listeners are attached on
 *   bind and dispatch `cel:notebook:editor-properties-changed` DOM events; the
 *   Cocoon `ExtHostNotebookEditors$acceptEditorPropertiesChanged`/
 *   `$acceptEditorViewColumns` forwards run only in the non-native fallback.
 * - `MUST NOT` throw when a DOM event, service or Tauri invoke is unavailable.
 * - Non-native fallback (`IsNativeExtensionHostRPC()` false) only:
 *   - DOM `cel:notebook:close` forwards `{ uri }` to Mountain's
 *     `sky:notebook:closed` IPC command (`Kernel::CloseNotebook::Fn`); a failed
 *     command is reported through `RecordDiagnostic` and swallowed.
 *   - DOM `cel:notebook:kernel-source-actions` ->
 *     `sky:notebook:provideKernelSourceActions`, `cel:notebook:variables` ->
 *     `sky:notebook:provideVariables` and
 *     `cel:notebook:post-renderer-message` ->
 *     `sky:notebook:postRendererMessage` call Mountain's kernel helpers, and
 *     `INotebookRendererMessagingService.onShouldPostMessage` forwards renderer
 *     messages through the same `sky:notebook:postRendererMessage` command.
 *   - Workbench `INotebookService` models (`onDidAddNotebookDocument` plus a
 *     scan of `getNotebookTextModels()` at install and on `cel:services-ready`)
 *     get an `onDidChangeContent` listener that converts raw events exactly
 *     like stock `MainThreadNotebookDocuments` and sends `cocoon:notify`
 *     `ExtHostNotebookDocuments$acceptModelChanged` with `[uri, { value:
 *     { rawEvents, versionId } }, dirty, metadata?]`. Kind 1 (`ModelChange`)
 *     maps cells to `NotebookCellDto`; kind 2 (`Move`) forwards `index`/
 *     `length`/`newIdx`; kind 5 (`ChangeCellLanguage`), 7
 *     (`ChangeCellMetadata`), 10 (`ChangeCellContent`) and 12
 *     (`ChangeCellInternalMetadata`) forward their fields; kind 8 (`Output`)
 *     forwards `{ kind, index, outputs: [{ outputId, metadata, items: [{ mime,
 *     valueBytes }] }] }` and kind 9 (`OutputItem`) forwards `{ kind, index,
 *     outputId, outputItems: [{ mime, valueBytes }], append }` (base64
 *     `valueBytes` that Cocoon's `Reverse` revives into `VSBuffer`); kind 11
 *     (`ChangeDocumentMetadata`) becomes the trailing `metadata` argument;
 *     kinds 6 (`Initialize`), 13 (`ChangeCellMime`) and 100 (`Unknown`) are
 *     skipped, matching stock. `versionId` is the workbench model version and
 *     `dirty` comes from `NotebookModelResolver.isDirty(uri)` (falling back to
 *     `true`); resolver `onDidChangeDirty`/`onDidSaveNotebook` mirror
 *     `$acceptDirtyStateChanged`/`$acceptModelSaved` for bound URIs. State
 *     machine per model: `Opened` -> `Edited` -> `ChangedNotified`; invariant:
 *     no lost edits (listener attached at model add, and every content event
 *     of a model bound with `versionId > 0` resynchronizes the full cell list
 *     until the ext host knows the document, then normal incremental forwarding
 *     resumes; any conversion failure falls back to the same full-state
 *     resync).
 *
 * ## Limits
 *
 * - The workbench notebook services are resolved lazily from
 *   `__CEL_SERVICES__`; before `Rest`'s `CELExposeAccessor` has populated the
 *   bag (or in a host without notebook contributions) `cel:notebook:bound`
 *   reports `model: false` and `editorIDs: []`, and the DOM mirror is the only
 *   notebook surface.
 * - Kernel registration, selection, execution, renderer messaging, save and
 *   cell-status-bar provider pulls are stock-renderer-owned in native RPC; the
 *   Mountain/Sky kernel mirror and the `sky://notebook/kernel-*`,
 *   `sky://notebook/editor-properties-changed` and
 *   `sky://notebook/document-changed` channels were emitted only by refused
 *   MainThread notebook arms and are removed. Mountain keeps the
 *   `sky:notebook:closed`/`provideKernelSourceActions`/`provideVariables`/
 *   `postRendererMessage` IPC helpers for the non-native fallback and
 *   Mountain-origin callers.
 * - `cel:notebook:close`/`kernel-source-actions`/`variables`/
 *   `post-renderer-message` are fallback-only: the stock workbench notebook UI
 *   drives notebook close, kernels and renderer messages directly through
 *   stock `MainThreadNotebook*`, so these DOM events are not registered under
 *   native RPC. `cel:notebook:save` is removed: `trySaveNotebook` is owned by
 *   stock `MainThreadNotebookDocuments` and refused by the Mountain ownership
 *   gate, so the old `DispatchFrontendCommand` fallback could never succeed.
 * - A workbench model created without an observed `sky://notebook/opened`
 *   event keeps resynchronizing on every content event (full-cell
 *   `ModelChange`) until an opened event or `NotebookOpenedHas` confirms the
 *   ext host knows the document; the ext host ignores a resync for an unknown
 *   document, so pre-bind edits are never dropped.
 * - The fallback mirrors stock `MainThreadNotebookDocuments` only; it does not
 *   synthesize Mountain-stored document versions (Mountain's stored `version`
 *   is 1-based and belongs to the Mountain-origin `Notebook::WorkbenchNotebook` state, not
 *   to the ext-host document).
 */

import EncodeBytesBase64 from "@codeeditorland/common/Target/Function/EncodeBytesBase64.js";

import { MintRequestID } from "@codeeditorland/common/Target/Function/Identity.js";

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { HostInvoke } from "../../Polyfill/Host.js";

import { IsNativeExtensionHostRPC } from "./NativeExtensionHostRPC.js";

import { Relay } from "./Relay.js";

import { OnServicesReady } from "./ServiceReadiness.js";

import { ReadCelService } from "./Services.Registry.js";

/** Resolves the live `__CEL_SERVICES__` bag, or `undefined` when absent. */
const Services = (): any => {
	try {
		return ReadCelService();
	} catch {
		return undefined;
	}
};

/** Sends one `{ uri }` close request to Mountain's notebook close effect. */
const CloseNotebook = async (URI: unknown): Promise<void> => {
	const URIValue =
		typeof URI === "string"
			? URI
			: URI && typeof URI === "object"
				? URI
				: "";

	if (!URIValue) return;

	try {
		const Call = HostInvoke();

		if (!Call) return;

		await Call("MountainIPCInvoke", {
			method: "sky:notebook:closed",

			params: [{ uri: URIValue }],
		});
	} catch (Caught) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Notebooks] close request failed for ${String(URIValue)}: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

			{
				Source: "InstallNotebooks.ts:CloseNotebook",
				Tag: "sky-bridge",
			},
		);
	}
};

/** Sends one `MountainIPCInvoke` call and resolves `undefined` on failure. */
const InvokeMountain = async (
	Method: string,

	Params: unknown[],
): Promise<any> => {
	try {
		const Call = HostInvoke();

		if (typeof Call !== "function") return undefined;

		return await Call("MountainIPCInvoke", {
			method: Method,

			params: Params,
		});
	} catch {
		return undefined;
	}
};

/** Sends one `cocoon:notify` fire-and-forget reverse notification. */
const NotifyCocoon = async (
	Method: string,

	Payload: unknown,
): Promise<void> => {
	try {
		const Call = HostInvoke();

		if (typeof Call !== "function") return;

		await Call("MountainIPCInvoke", {
			method: Channel.CocoonNotify,

			params: [Method, Payload],
		});
	} catch {
		/* best-effort reverse notification */
	}
};

/** Dispatches one custom DOM event when a window is available. */
const DispatchDOM = (Name: string, Detail: unknown): void => {
	try {
		if (typeof window !== "undefined" && window.dispatchEvent) {
			window.dispatchEvent(new CustomEvent(Name, { detail: Detail }));
		}
	} catch {
		/* DOM mirror is best-effort */
	}
};

/** Workbench notebook editors that already have property listeners attached. */
let BoundEditors = new WeakSet<object>();

/** Notebooks announced through `sky://notebook/opened`, keyed by URI text. */
const OpenedNotebooks = new Map<string, { uri: unknown; viewType: string }>();

/** Normalizes cell-range lists (`{ start, end }`) from arrays or envelopes. */
const RangeListOf = (Value: unknown): any[] => {
	return (
		Array.isArray(Value)
			? Value
			: Array.isArray((Value as any)?.selections)
				? (Value as any).selections
				: Array.isArray((Value as any)?.ranges)
					? (Value as any).ranges
					: []
	).map((Each: any) => {
		if (
			Each &&
			typeof Each === "object" &&
			typeof Each.start === "number" &&
			typeof Each.end === "number"
		) {
			return { end: Each.end, start: Each.start };
		}

		return Each;
	});
};

/** Builds `INotebookEditorPropertiesChangeData` from a Mountain/DOM payload. */
const PropertiesDataOf = (Payload: any): any => {
	const Data: any = {};

	if (Payload?.selections !== undefined) {
		Data.selections = { selections: RangeListOf(Payload.selections) };
	}

	if (Payload?.visibleRanges !== undefined) {
		Data.visibleRanges = { ranges: RangeListOf(Payload.visibleRanges) };
	}

	return Data;
};

/** Forwards one editor-properties snapshot to Cocoon (non-native fallback). */
const ForwardEditorProperties = (
	Payload: any,

	EditorIDOverride?: string,
): void => {
	try {
		const EditorID = String(
			EditorIDOverride ?? Payload?.editorId ?? Payload?.id ?? "",
		);

		if (!EditorID) return;

		const Data = PropertiesDataOf(Payload);

		if (Data.selections || Data.visibleRanges) {
			void NotifyCocoon(
				"ExtHostNotebookEditors$acceptEditorPropertiesChanged",

				[EditorID, Data],
			);
		}

		const ViewColumn = Payload?.viewColumn;

		if (typeof ViewColumn === "number" && Number.isFinite(ViewColumn)) {
			void NotifyCocoon(
				"ExtHostNotebookEditors$acceptEditorViewColumns",

				[{ [EditorID]: ViewColumn }],
			);
		}
	} catch (Caught) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Notebooks] editor properties forward failed: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

			{
				Source: "InstallNotebooks.ts:ForwardEditorProperties",
				Tag: "sky-bridge",
			},
		);
	}
};

/**
 * Attaches selection/visible-range senders to one workbench notebook editor so
 * workbench changes reach the Sky DOM mirror and, in the non-native fallback,
 * the extension host.
 */
const BindEditor = (
	Editor: any,

	EditorID: string,

	NativeExtensionHostOwnsNotebooks: boolean,
): void => {
	try {
		if (!Editor || typeof Editor !== "object" || BoundEditors.has(Editor)) {
			return;
		}

		BoundEditors.add(Editor);

		const Send = (Kind: "selections" | "visibleRanges"): void => {
			try {
				const Payload: any = { editorId: EditorID };

				if (Kind === "selections") {
					Payload.selections =
						typeof Editor.getSelections === "function"
							? Editor.getSelections()
							: [];
				} else {
					Payload.visibleRanges = Array.isArray(Editor.visibleRanges)
						? Editor.visibleRanges
						: [];
				}

				if (!NativeExtensionHostOwnsNotebooks) {
					ForwardEditorProperties(Payload);
				}

				DispatchDOM("cel:notebook:editor-properties-changed", Payload);
			} catch {
				/* swallow - listener stays attached for later changes */
			}
		};

		if (typeof Editor.onDidChangeSelection === "function") {
			Editor.onDidChangeSelection(() => Send("selections"));
		}

		if (typeof Editor.onDidChangeVisibleRanges === "function") {
			Editor.onDidChangeVisibleRanges(() => Send("visibleRanges"));
		}
	} catch {
		/* swallow - editor service shapes vary */
	}
};

/** Reads a URI string/component/`URI` value into its text form. */
const URIText = (URI: unknown): string => {
	if (typeof URI === "string") return URI;

	if (!URI || typeof URI !== "object") return "";

	const Value = URI as any;

	try {
		if (
			typeof Value.toString === "function" &&
			Value.toString !== Object.prototype.toString
		) {
			return String(Value.toString());
		}
	} catch {
		/* fall through to the component fields */
	}

	return String(Value.path ?? Value.fsPath ?? Value.external ?? "");
};

/** Revives a URI payload through the workbench `URI` class when exposed. */
const ReviveURI = (URI: unknown): unknown => {
	const URIService = Services()?.URI;

	if (!URIService) return URI;

	try {
		if (typeof URIService.revive === "function")
			return URIService.revive(URI);

		if (typeof URIService.parse === "function") {
			const Text = URIText(URI);

			return Text ? URIService.parse(Text) : URI;
		}
	} catch {
		/* fall through to the raw payload */
	}

	return URI;
};

/**
 * Resolves the workbench notebook model/editor state for one opened notebook
 * URI through the exposed `INotebookService` and `INotebookEditorService`.
 */
const ResolveNotebookContext = (
	URI: unknown,

	NativeExtensionHostOwnsNotebooks: boolean,
): { editorIDs: string[]; model: boolean } => {
	const Bag = Services();

	const Notebook = Bag?.Notebook ?? Bag?.NotebookService;

	const Editors = Bag?.NotebookEditor ?? Bag?.NotebookEditorService;

	const Target = URIText(URI);

	const EditorIDs: string[] = [];

	try {
		const List = Editors?.listNotebookEditors?.();

		if (Array.isArray(List)) {
			for (const Editor of List) {
				const EditorURI = URIText(
					Editor?.getViewModel?.()?.notebookDocument?.uri,
				);

				if (
					EditorURI &&
					Target &&
					(EditorURI === Target ||
						EditorURI.endsWith(Target) ||
						Target.endsWith(EditorURI))
				) {
					const ID = Editor?.getId?.();

					if (typeof ID === "string" && ID.length > 0) {
						EditorIDs.push(ID);

						BindEditor(
							Editor,
							ID,
							NativeExtensionHostOwnsNotebooks,
						);
					}
				}
			}
		}
	} catch {
		/* the editor service may not be populated yet */
	}

	let Model = false;

	try {
		Model = Boolean(Notebook?.getNotebookTextModel?.(ReviveURI(URI)));
	} catch {
		Model = false;
	}

	return { editorIDs: EditorIDs, model: Model };
};

// ===== Workbench notebook model edits forwarded to the ext host (fallback) =====
//
// Non-native fallback only: stock `MainThreadNotebookDocuments` owns these
// model-change notifications in native RPC. The converter below mirrors stock
// exactly (raw event kinds 1, 2, 5, 7, 8, 9, 10, 12; kind 11 as the trailing
// metadata argument; 6/13/100 skipped) and passes the workbench model versionId
// through unchanged.

/** `NotebookCellsChangeType` values from the compiled workbench enum. */
const NotebookCellsChangeKind = {
	ChangeCellContent: 10,

	ChangeCellInternalMetadata: 12,

	ChangeCellLanguage: 5,

	ChangeCellMetadata: 7,

	ChangeCellMime: 13,

	ChangeDocumentMetadata: 11,

	Initialize: 6,

	ModelChange: 1,

	Move: 2,

	Output: 8,

	OutputItem: 9,

	Unknown: 100,
} as const;

/** Delete count used by a catch-up `ModelChange` (clears every ext-host cell). */
const NotebookResyncDeleteCount = 1000000000;

/** One bound workbench notebook model and its listener state. */
interface NotebookModelBinding {
	model: any;

	uri: any;

	payload: unknown;

	key: string;

	lastVersionId: number;

	needsCatchUp: boolean;

	phase: "Opened" | "Edited" | "ChangedNotified";

	dispose: () => void;
}

/** Bound models by instance and by URI text. */
let BoundNotebookModels = new WeakMap<object, NotebookModelBinding>();

const NotebookModelBindings = new Map<string, NotebookModelBinding>();

/** One-shot service hooks (model add/remove, dirty/save, services-ready). */
let NotebookModelEventsHooked = false;

let NotebookModelResolverHooked = false;

let NotebookModelServicesReadyHooked = false;

let NotebookModelOpenedHooked = false;

/** JSON-safe URI components (`NormalizeURI` accepts this shape). */
const NotebookURIPayload = (URI: unknown): unknown => {
	const Value = URI as any;

	if (
		Value &&
		typeof Value === "object" &&
		typeof Value.scheme === "string" &&
		typeof Value.path === "string"
	) {
		return {
			authority:
				typeof Value.authority === "string" ? Value.authority : "",

			fragment: typeof Value.fragment === "string" ? Value.fragment : "",

			path: Value.path,

			query: typeof Value.query === "string" ? Value.query : "",

			scheme: Value.scheme,
		};
	}

	return URIText(URI);
};

/**
 * Whether `sky://notebook/opened` announced the notebook for `URI`. The opened
 * payload carries URI components (whose `URIText` is the path) while a
 * workbench model URI stringifies to the full `scheme:path`, so both forms are
 * matched by suffix, the same way `ResolveNotebookContext` pairs editors.
 */
const NotebookOpenedHas = (URI: unknown): boolean => {
	const Target = URIText(URI);

	if (!Target) return false;

	if (OpenedNotebooks.has(Target)) return true;

	for (const Known of OpenedNotebooks.keys()) {
		if (!Known) continue;

		if (
			Target === Known ||
			Target.endsWith(Known) ||
			Known.endsWith(Target)
		) {
			return true;
		}
	}

	return false;
};

/** Base64-encodes bytes, or `undefined` when no codec is available. */
const NotebookBytesBase64 = (Bytes: Uint8Array): string | undefined => {
	try {
		return EncodeBytesBase64(Bytes);
	} catch {
		return undefined;
	}
};

/** Extracts bytes from a VSBuffer-like, view, array or text value. */
const NotebookValueBytes = (Value: unknown): Uint8Array | undefined => {
	if (Value === null || Value === undefined) return undefined;

	if (typeof Value === "string") {
		const Encoder =
			typeof TextEncoder !== "undefined" ? new TextEncoder() : undefined;

		return Encoder ? Encoder.encode(Value) : undefined;
	}

	if (typeof ArrayBuffer !== "undefined" && Value instanceof ArrayBuffer) {
		return new Uint8Array(Value);
	}

	if (ArrayBuffer.isView(Value)) {
		return new Uint8Array(
			(Value as any).buffer,

			(Value as any).byteOffset ?? 0,

			(Value as any).byteLength ?? 0,
		);
	}

	if (Array.isArray(Value)) {
		if (Value.every((Each) => typeof Each === "number")) {
			return Uint8Array.from(Value.map((Each) => Number(Each) & 0xff));
		}

		return undefined;
	}

	if (typeof Value === "object") {
		const Record = Value as Record<string, unknown>;

		for (const Field of [
			"buffer",

			"valueBytes",

			"ValueBytes",

			"bytes",

			"data",
		]) {
			const Inner = Record[Field];

			if (Inner !== undefined && Inner !== Value) {
				const Bytes = NotebookValueBytes(Inner);

				if (Bytes) return Bytes;
			}
		}

		const Keys = Object.keys(Record);

		if (
			Keys.length > 0 &&
			Keys.every(
				(Key) => /^\d+$/.test(Key) && typeof Record[Key] === "number",
			)
		) {
			const Bytes = new Uint8Array(Math.max(...Keys.map(Number)) + 1);

			for (const Key of Keys) {
				Bytes[Number(Key)] = Number(Record[Key]) & 0xff;
			}

			return Bytes;
		}
	}

	return undefined;
};

/** Maps one workbench output item to `{ mime, valueBytes: "<base64>" }`. */
const NotebookOutputItemDto = (Item: any): any => {
	const MIME = typeof Item?.mime === "string" ? Item.mime : "";

	const Bytes = NotebookValueBytes(
		Item?.data ??
			Item?.valueBytes ??
			Item?.ValueBytes ??
			Item?.value ??
			Item?.Value,
	);

	const Encoded = Bytes ? NotebookBytesBase64(Bytes) : undefined;

	if (Encoded !== undefined) {
		return { mime: MIME, valueBytes: Encoded };
	}

	// Without a base64 codec, send the raw byte array: Cocoon's
	// `VSBufferOf` decodes numeric arrays as well.
	return Bytes
		? { mime: MIME, valueBytes: Array.from(Bytes) }
		: { mime: MIME };
};

/** Maps one workbench output (DTO or model) to the ext-host output DTO. */
const NotebookOutputDto = (Output: any): any => {
	return {
		items: (Array.isArray(Output?.outputs)
			? Output.outputs
			: Array.isArray(Output?.items)
				? Output.items
				: []
		).map(NotebookOutputItemDto),

		metadata: Output?.metadata ?? {},

		outputId: Output?.outputId ?? Output?.id ?? "",
	};
};

/** Reads one cell's source as the ext-host line array. */
const NotebookCellSourceLines = (Cell: any): string[] => {
	try {
		if (
			Cell?.textBuffer &&
			typeof Cell.textBuffer.getLinesContent === "function"
		) {
			const Lines = Cell.textBuffer.getLinesContent();

			if (Array.isArray(Lines)) {
				return Lines.map((Each: any) => String(Each));
			}
		}
	} catch {
		/* fall through to the cell value */
	}

	const Text =
		typeof Cell?.getValue === "function"
			? Cell.getValue()
			: (Cell?.source ?? Cell?.value);

	if (Array.isArray(Text)) return Text.map((Each: any) => String(Each));

	if (typeof Text === "string") return Text.split(/\r?\n/);

	return [];
};

/** Reads one cell's EOL from its text buffer. */
const NotebookCellEol = (Cell: any): string => {
	try {
		if (Cell?.textBuffer && typeof Cell.textBuffer.getEOL === "function") {
			const Eol = Cell.textBuffer.getEOL();

			if (typeof Eol === "string" && Eol.length > 0) return Eol;
		}
	} catch {
		/* default */
	}

	return "\n";
};

/** Maps one workbench cell to the ext-host `NotebookCellDto` shape. */
const NotebookCellDto = (Cell: any): any => {
	const Kind =
		typeof Cell?.cellKind === "number"
			? Cell.cellKind
			: typeof Cell?.kind === "number"
				? Cell.kind
				: 2;

	const Language =
		typeof Cell?.language === "string"
			? Cell.language
			: typeof Cell?.languageId === "string"
				? Cell.languageId
				: "plaintext";

	return {
		cellKind: Kind,

		eol: NotebookCellEol(Cell),

		handle: typeof Cell?.handle === "number" ? Cell.handle : 0,

		internalMetadata:
			Cell?.internalMetadata ?? Cell?.executionSummary ?? {},

		language: Language,

		metadata: Cell?.metadata ?? {},

		outputs: Array.isArray(Cell?.outputs)
			? Cell.outputs.map(NotebookOutputDto)
			: [],

		source: NotebookCellSourceLines(Cell),

		uri: NotebookURIPayload(
			Cell?.uri ?? Cell?.document ?? Cell?.documentUri ?? "",
		),
	};
};

/** Maps every cell of a workbench model to the ext-host cell DTO list. */
const NotebookModelCellsDto = (Model: any): any[] => {
	return (Array.isArray(Model?.cells) ? Model.cells : []).map(
		NotebookCellDto,
	);
};

/**
 * Converts workbench raw events to the ext-host raw event shapes exactly like
 * stock `MainThreadNotebookDocuments`.
 */
const ConvertNotebookRawEvents = (
	RawEvents: any[],
): {
	metadata: any | undefined;

	metadataChanged: boolean;

	rawEvents: any[];
} => {
	const Out: any[] = [];

	let Metadata: any = undefined;

	let MetadataChanged = false;

	for (const Event of RawEvents) {
		if (!Event || typeof Event !== "object") continue;

		const Kind = Event.kind;

		if (Kind === NotebookCellsChangeKind.ModelChange) {
			Out.push({
				changes: (Array.isArray(Event.changes) ? Event.changes : []).map(
					(Change: any) => [
						Array.isArray(Change) ? Change[0] : 0,
						Array.isArray(Change) ? Change[1] : 0,
						(Array.isArray(Change) && Array.isArray(Change[2])
							? Change[2]
							: []
						).map(NotebookCellDto),
					],
				),

				kind: Kind,
			});
		} else if (Kind === NotebookCellsChangeKind.Move) {
			Out.push({
				index: Event.index,

				kind: Kind,

				length: Event.length,

				newIdx: Event.newIdx,
			});
		} else if (Kind === NotebookCellsChangeKind.Output) {
			Out.push({
				index: Event.index,

				kind: Kind,

				outputs: (Array.isArray(Event.outputs) ? Event.outputs : []).map(
					NotebookOutputDto,
				),
			});
		} else if (Kind === NotebookCellsChangeKind.OutputItem) {
			const RawItems = Array.isArray(Event.outputItems)
				? Event.outputItems
				: Array.isArray(Event.items)
					? Event.items
					: [];

			Out.push({
				append: Boolean(Event.append),

				index: Event.index,

				kind: Kind,

				outputId: Event.outputId ?? Event.id,

				outputItems: RawItems.map(NotebookOutputItemDto),
			});
		} else if (Kind === NotebookCellsChangeKind.ChangeCellLanguage) {
			Out.push({
				index: Event.index,
				kind: Kind,
				language: Event.language,
			});
		} else if (Kind === NotebookCellsChangeKind.ChangeCellMetadata) {
			Out.push({
				index: Event.index,

				kind: Kind,

				metadata: Event.metadata ?? {},
			});
		} else if (Kind === NotebookCellsChangeKind.ChangeCellContent) {
			Out.push({ index: Event.index, kind: Kind });
		} else if (
			Kind === NotebookCellsChangeKind.ChangeCellInternalMetadata
		) {
			Out.push({
				index: Event.index,

				internalMetadata: Event.internalMetadata ?? {},

				kind: Kind,
			});
		} else if (Kind === NotebookCellsChangeKind.ChangeDocumentMetadata) {
			MetadataChanged = true;

			if (Event.metadata !== undefined) Metadata = Event.metadata;
		}

		// Kinds 6 (Initialize), 13 (ChangeCellMime) and 100 (Unknown) are
		// intentionally skipped, matching stock MainThreadNotebookDocuments.
	}

	return {
		metadata: Metadata,

		metadataChanged: MetadataChanged,

		rawEvents: Out,
	};
};

/** Reads the current dirty flag of one bound workbench notebook model. */
const NotebookModelDirtyOf = (Binding: NotebookModelBinding): boolean => {
	try {
		const Bag = Services();

		const Resolver =
			Bag?.NotebookModelResolver ??
			Bag?.NotebookEditorModelResolverService;

		if (Resolver && typeof Resolver.isDirty === "function") {
			const Dirty = Resolver.isDirty(Binding.uri);

			if (typeof Dirty === "boolean") return Dirty;
		}
	} catch {
		/* fall back to dirty */
	}

	return true;
};

/** Sends one converted change batch to Cocoon and mirrors it as a DOM event. */
const SendNotebookModelChanged = (
	Binding: NotebookModelBinding,

	RawEvents: any[],

	VersionID: number,

	MetadataChanged: boolean,

	Metadata?: any,
): void => {
	const Dirty = NotebookModelDirtyOf(Binding);

	const Args: any[] = [
		Binding.payload,

		{ value: { rawEvents: RawEvents, versionId: VersionID } },

		Dirty,
	];

	const NewMetadata = MetadataChanged
		? (Metadata ?? Binding.model?.metadata ?? {})
		: undefined;

	if (MetadataChanged) Args.push(NewMetadata);

	void NotifyCocoon(
		"ExtHostNotebookDocuments$acceptModelChanged",

		Args,
	);

	Binding.lastVersionId = VersionID;

	Binding.phase = "ChangedNotified";

	DispatchDOM("cel:notebook:document-changed", {
		dirty: Dirty,

		metadata: NewMetadata,

		rawEvents: RawEvents,

		uri: Binding.payload,

		versionId: VersionID,
	});
};

/**
 * Resynchronizes one bound model by replacing every ext-host cell with the
 * workbench model's current cells (used when edits predate the listener or a
 * conversion fails).
 */
const ResyncNotebookModel = (
	Binding: NotebookModelBinding,

	VersionID?: number,
): void => {
	const Version =
		typeof VersionID === "number"
			? VersionID
			: typeof Binding.model?.versionId === "number"
				? Binding.model.versionId
				: Binding.lastVersionId;

	const Cells = NotebookModelCellsDto(Binding.model);

	SendNotebookModelChanged(
		Binding,

		[
			{
				changes: [[0, NotebookResyncDeleteCount, Cells]],

				kind: NotebookCellsChangeKind.ModelChange,
			},
		],

		Version,

		true,

		Binding.model?.metadata ?? {},
	);
};

/** Handles one workbench notebook model content event. */
const OnNotebookModelContentChanged = (
	Binding: NotebookModelBinding,

	Event: any,
): void => {
	try {
		const RawEvents = Array.isArray(Event?.rawEvents)
			? Event.rawEvents
			: [];

		const VersionID =
			typeof Event?.versionId === "number"
				? Event.versionId
				: typeof Binding.model?.versionId === "number"
					? Binding.model.versionId
					: Binding.lastVersionId;

		// Edits made before the listener attached (model bound at versionId >
		// 0) are resynchronized on every event until the ext host knows the
		// document; the resync already includes the edit that triggered this
		// event. The ext host ignores a resync for a document it does not know
		// yet, so clearing only after `NotebookOpenedHas` never drops pre-bind
		// edits.
		if (Binding.needsCatchUp) {
			ResyncNotebookModel(Binding, VersionID);

			if (NotebookOpenedHas(Binding.uri)) Binding.needsCatchUp = false;

			return;
		}

		const Converted = ConvertNotebookRawEvents(RawEvents);

		if (Converted.rawEvents.length === 0 && !Converted.metadataChanged) {
			Binding.lastVersionId = VersionID;

			return;
		}

		Binding.phase = "Edited";

		SendNotebookModelChanged(
			Binding,

			Converted.rawEvents,

			VersionID,

			Converted.metadataChanged,

			Converted.metadata,
		);
	} catch (Caught) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Notebooks] workbench model change forward failed for ${Binding.key}: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

			{
				Source: "InstallNotebooks.ts:OnNotebookModelContentChanged",
				Tag: "sky-bridge",
			},
		);

		// Invariant: never lose an edit; fall back to a full-state resync.
		try {
			ResyncNotebookModel(Binding);
		} catch {
			/* best-effort resync */
		}
	}
};

/** Attaches one `onDidChangeContent` listener to a workbench notebook model. */
const AttachNotebookModel = (Model: any): void => {
	try {
		if (!Model || typeof Model !== "object") return;

		if (typeof Model.onDidChangeContent !== "function") return;

		if (BoundNotebookModels.has(Model)) return;

		const URI = Model.uri;

		const Key = URIText(URI);

		const Binding: NotebookModelBinding = {
			dispose: () => {},

			key: Key,

			lastVersionId:
				typeof Model.versionId === "number" ? Model.versionId : 0,

			model: Model,

			needsCatchUp:
				typeof Model.versionId === "number" && Model.versionId > 0,

			payload: NotebookURIPayload(URI),

			phase: "Opened",

			uri: URI,
		};

		const Disposable = Model.onDidChangeContent((Event: any): void =>
			OnNotebookModelContentChanged(Binding, Event),
		);

		Binding.dispose =
			typeof Disposable === "function"
				? Disposable
				: () => {
						try {
							Disposable?.dispose?.();
						} catch {
							/* best-effort disposal */
						}
					};

		BoundNotebookModels.set(Model, Binding);

		if (Key) NotebookModelBindings.set(Key, Binding);

		// Catch up edits made before the listener attached when the ext host
		// already knows the document; otherwise the first content event or the
		// opened event resynchronizes.
		if (Binding.needsCatchUp && Key && NotebookOpenedHas(URI)) {
			Binding.needsCatchUp = false;

			ResyncNotebookModel(Binding, Binding.lastVersionId);
		}
	} catch (Caught) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Notebooks] workbench model bind failed: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

			{
				Source: "InstallNotebooks.ts:AttachNotebookModel",
				Tag: "sky-bridge",
			},
		);
	}
};

/** Disposes one bound model's listener when the workbench removes it. */
const DetachNotebookModel = (Model: any): void => {
	try {
		const Binding = BoundNotebookModels.get(Model);

		if (!Binding) return;

		Binding.dispose();

		BoundNotebookModels.delete(Model);

		if (Binding.key && NotebookModelBindings.get(Binding.key) === Binding) {
			NotebookModelBindings.delete(Binding.key);
		}
	} catch {
		/* best-effort detach */
	}
};

/**
 * Mirrors workbench dirty/save state from `INotebookEditorModelResolverService`
 * for URIs the ext host already knows (non-native fallback).
 */
const HookNotebookModelResolver = (): void => {
	if (NotebookModelResolverHooked) return;

	try {
		const Bag = Services();

		const Resolver =
			Bag?.NotebookModelResolver ??
			Bag?.NotebookEditorModelResolverService;

		if (!Resolver) return;

		if (typeof Resolver.onDidChangeDirty === "function") {
			Resolver.onDidChangeDirty((Model: any): void => {
				try {
					const URI =
						Model?.resource ?? Model?.notebook?.uri ?? Model?.uri;

					const Key = URIText(URI);

					if (
						!Key ||
						(!NotebookOpenedHas(URI) &&
							!NotebookModelBindings.has(Key))
					) {
						return;
					}

					const Dirty =
						typeof Model?.isDirty === "function"
							? Boolean(Model.isDirty())
							: typeof Resolver.isDirty === "function"
								? Boolean(Resolver.isDirty(URI))
								: true;

					void NotifyCocoon(
						"ExtHostNotebookDocuments$acceptDirtyStateChanged",

						[NotebookURIPayload(URI), Dirty],
					);

					DispatchDOM("cel:notebook:dirty-changed", {
						dirty: Dirty,

						uri: NotebookURIPayload(URI),
					});
				} catch {
					/* best-effort dirty mirror */
				}
			});
		}

		if (typeof Resolver.onDidSaveNotebook === "function") {
			Resolver.onDidSaveNotebook((Resource: any): void => {
				try {
					const Key = URIText(Resource);

					if (
						!Key ||
						(!NotebookOpenedHas(Resource) &&
							!NotebookModelBindings.has(Key))
					) {
						return;
					}

					void NotifyCocoon(
						"ExtHostNotebookDocuments$acceptModelSaved",

						[NotebookURIPayload(Resource)],
					);
				} catch {
					/* best-effort save mirror */
				}
			});
		}

		NotebookModelResolverHooked = true;
	} catch {
		/* optional service events */
	}
};

/**
 * Binds every workbench notebook model and hooks model add/remove and
 * services-ready rebinding (idempotent; non-native fallback only).
 */
const BindNotebookModels = (): void => {
	try {
		if (
			!NotebookModelOpenedHooked &&
			typeof document !== "undefined" &&
			document.addEventListener
		) {
			NotebookModelOpenedHooked = true;

			// `sky://notebook/opened` is relayed as a document event before the
			// opened handler records the URI: resync any model that was bound
			// with pre-bind edits and attach listeners for a late model.
			document.addEventListener(
				"cel:notebook:opened",

				(Event: Event): void => {
					try {
						const Detail = (Event as CustomEvent).detail as any;

						const Target = URIText(Detail?.uri ?? Detail);

						for (const Binding of NotebookModelBindings.values()) {
							if (!Binding.needsCatchUp) continue;

							const Bound = URIText(Binding.uri);

							if (
								Target &&
								Bound &&
								(Bound === Target ||
									Bound.endsWith(Target) ||
									Target.endsWith(Bound))
							) {
								Binding.needsCatchUp = false;

								ResyncNotebookModel(
									Binding,

									Binding.lastVersionId,
								);
							}
						}

						BindNotebookModels();
					} catch {
						/* best-effort opened resync */
					}
				},
			);
		}

		if (!NotebookModelServicesReadyHooked) {
			NotebookModelServicesReadyHooked = true;

			OnServicesReady(
				() => {
					try {
						BindNotebookModels();
					} catch {
						/* best-effort rebind */
					}
				},

				{ Once: false },
			);
		}

		const Bag = Services();

		const Notebook = Bag?.Notebook ?? Bag?.NotebookService;

		HookNotebookModelResolver();

		if (!Notebook) return;

		if (!NotebookModelEventsHooked) {
			try {
				if (typeof Notebook.onDidAddNotebookDocument === "function") {
					Notebook.onDidAddNotebookDocument((Model: any): void =>
						AttachNotebookModel(Model),
					);
				}
			} catch {
				/* optional event */
			}

			try {
				if (
					typeof Notebook.onDidRemoveNotebookDocument === "function"
				) {
					Notebook.onDidRemoveNotebookDocument((Model: any): void =>
						DetachNotebookModel(Model),
					);
				}
			} catch {
				/* optional event */
			}

			NotebookModelEventsHooked = true;
		}

		let Models: any[] = [];

		try {
			if (typeof Notebook.getNotebookTextModels === "function") {
				const Listed = Notebook.getNotebookTextModels();

				if (Listed && typeof Listed[Symbol.iterator] === "function") {
					Models = Array.from(Listed);
				}
			}
		} catch {
			Models = [];
		}

		for (const Model of Models) AttachNotebookModel(Model);
	} catch (Caught) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Notebooks] workbench model scan failed: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

			{
				Source: "InstallNotebooks.ts:BindNotebookModels",
				Tag: "sky-bridge",
			},
		);
	}
};

/**
 * Register the notebook lifecycle channels, the workbench-service binding and
 * the non-native fallback DOM/save/pull/message bridges.
 */
export default async (Dependencies: {
	Register: (
		Channel: string,

		Handler: (Payload: any) => void,
	) => Promise<void>;

	RegisterCleanup?: (Cleanup: () => void) => void;
}): Promise<void> => {
	const { Register, RegisterCleanup } = Dependencies;

	/** Stock `MainThreadNotebook*` owns every ext-host notebook flow under native RPC. */
	const NativeExtensionHostOwnsNotebooks = IsNativeExtensionHostRPC();

	const Cleanup = (): void => ResetNotebooksSession();

	if (typeof RegisterCleanup === "function") {
		RegisterCleanup(Cleanup);
	} else if (
		typeof window !== "undefined" &&
		typeof window.addEventListener === "function"
	) {
		window.addEventListener("pagehide", Cleanup, { once: true });
	}

	await Register(SkyEvent.NotebookOpened, (Payload: any): void => {
		Relay("cel:notebook:opened", Payload);

		try {
			const URI = Payload?.uri ?? Payload;

			OpenedNotebooks.set(URIText(URI), {
				uri: URI,
				viewType: Payload?.viewType ?? "",
			});

			const Context = ResolveNotebookContext(
				URI,
				NativeExtensionHostOwnsNotebooks,
			);

			DispatchDOM("cel:notebook:bound", {
				editorIDs: Context.editorIDs,

				model: Context.model,

				uri: URI,

				viewType: Payload?.viewType ?? "",
			});
		} catch {
			/* binding to the workbench service is best-effort */
		}
	});

	await Register(SkyEvent.NotebookClosed, (Payload: any): void => {
		Relay("cel:notebook:closed", Payload);

		try {
			OpenedNotebooks.delete(URIText(Payload?.uri ?? Payload));
		} catch {
			/* swallow */
		}
	});

	await Register(SkyEvent.NotebookCellStatusBar, (Payload: any): void => {
		Relay("cel:notebook:cell-status-bar", Payload);
	});

	// Re-bind opened notebooks when the workbench services appear late: the
	// `sky://notebook/opened` event can arrive before `__CEL_SERVICES__` is
	// populated, so the editor property listeners are attached here too.
	OnServicesReady(
		() => {
			try {
				for (const Entry of OpenedNotebooks.values()) {
					const Context = ResolveNotebookContext(
						Entry.uri,
						NativeExtensionHostOwnsNotebooks,
					);

					DispatchDOM("cel:notebook:bound", {
						editorIDs: Context.editorIDs,

						model: Context.model,

						uri: Entry.uri,

						viewType: Entry.viewType,
					});
				}
			} catch {
				/* swallow - binding is best-effort */
			}
		},

		{ Once: false },
	);

	if (NativeExtensionHostOwnsNotebooks) return;

	// ===== Non-native fallback: Mountain/Sky own the ext-host notebook relay =====

	if (typeof document !== "undefined") {
		const OnClose = (Event: Event): void => {
			try {
				const Detail = (Event as CustomEvent).detail as any;

				void CloseNotebook(
					Detail?.uri ?? Detail?.documentUri ?? Detail?.URI ?? Detail,
				);
			} catch (Caught) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					`[Sky:Notebooks] cel:notebook:close handler failed: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

					{
						Source: "InstallNotebooks.ts:OnClose",
						Tag: "sky-bridge",
					},
				);
			}
		};

		const OnKernelSourceActions = (Event: Event): void => {
			try {
				const Detail = (Event as CustomEvent).detail as any;

				const Handle =
					Detail?.handle ?? Detail?.providerHandle ?? Detail;

				if (Handle === undefined || Handle === null || Handle === "") {
					return;
				}

				void InvokeMountain(
					"sky:notebook:provideKernelSourceActions",

					[Handle],
				).then((Result) => {
					DispatchDOM("cel:notebook:kernel-source-actions-result", {
						actions: Array.isArray(Result)
							? Result
							: Array.isArray(Result?.value)
								? Result.value
								: [],

						handle: Handle,
					});
				});
			} catch (Caught) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					`[Sky:Notebooks] cel:notebook:kernel-source-actions handler failed: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

					{
						Source: "InstallNotebooks.ts:OnKernelSourceActions",
						Tag: "sky-bridge",
					},
				);
			}
		};

		const OnVariables = (Event: Event): void => {
			try {
				const Detail = (Event as CustomEvent).detail as any;

				const Handle = Detail?.handle ?? Detail?.kernelHandle;

				const NotebookURI = Detail?.uri ?? Detail?.notebookURI;

				if (
					Handle === undefined ||
					Handle === null ||
					Handle === "" ||
					!NotebookURI
				) {
					return;
				}

				const RequestID =
					typeof Detail?.requestId === "string" &&
					Detail.requestId.length > 0
						? Detail.requestId
						: `sky-notebook-variables-${MintRequestID()}`;

				void InvokeMountain("sky:notebook:provideVariables", [
					Handle,

					RequestID,

					NotebookURI,

					Detail?.parentId ?? null,

					Detail?.kind === "indexed" ? "indexed" : "named",

					typeof Detail?.start === "number" ? Detail.start : 0,
				]).then((Result) => {
					DispatchDOM("cel:notebook:variables-result", {
						handle: Handle,

						notebookURI: NotebookURI,

						requestId: RequestID,

						variables: Array.isArray(Result)
							? Result
							: Array.isArray(Result?.value)
								? Result.value
								: [],
					});
				});
			} catch (Caught) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					`[Sky:Notebooks] cel:notebook:variables handler failed: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

					{
						Source: "InstallNotebooks.ts:OnVariables",
						Tag: "sky-bridge",
					},
				);
			}
		};

		const OnPostRendererMessage = (Event: Event): void => {
			try {
				const Detail = (Event as CustomEvent).detail as any;

				const EditorID = Detail?.editorId ?? Detail?.editor ?? "";

				const RendererID = Detail?.rendererId ?? Detail?.renderer ?? "";

				const Message = Detail?.message ?? null;

				if (!EditorID && !RendererID) return;

				void InvokeMountain("sky:notebook:postRendererMessage", [
					EditorID,

					RendererID,

					Message,
				]);
			} catch (Caught) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					`[Sky:Notebooks] cel:notebook:post-renderer-message handler failed: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

					{
						Source: "InstallNotebooks.ts:OnPostRendererMessage",
						Tag: "sky-bridge",
					},
				);
			}
		};

		document.addEventListener("cel:notebook:close", OnClose);

		document.addEventListener(
			"cel:notebook:kernel-source-actions",

			OnKernelSourceActions,
		);

		document.addEventListener("cel:notebook:variables", OnVariables);

		document.addEventListener(
			"cel:notebook:post-renderer-message",

			OnPostRendererMessage,
		);
	}

	// Workbench-native renderer messaging: `INotebookRendererMessagingService`
	// fires `onShouldPostMessage` when a notebook renderer posts to its
	// extension; forward it through Mountain's `sky:notebook:postRendererMessage`
	// command (which sends `ExtHostNotebookRenderers$postRendererMessage`).
	try {
		const Bag = Services();

		const Messaging =
			Bag?.NotebookRendererMessaging ??
			Bag?.NotebookRendererMessagingService;

		if (Messaging && typeof Messaging.onShouldPostMessage === "function") {
			Messaging.onShouldPostMessage((Event: any): void => {
				try {
					const EditorID = Event?.editorId ?? Event?.editor ?? "";

					const RendererID =
						Event?.rendererId ?? Event?.renderer ?? "";

					if (!EditorID && !RendererID) return;

					void InvokeMountain("sky:notebook:postRendererMessage", [
						EditorID,

						RendererID,

						Event?.message ?? null,
					]);
				} catch (Caught) {
					RecordDiagnostic(
						DiagnosticEvent.BridgeServiceCallFailed,

						`[Sky:Notebooks] renderer onShouldPostMessage failed: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

						{
							Source: "InstallNotebooks.ts:onShouldPostMessage",
							Tag: "sky-bridge",
						},
					);
				}
			});
		}
	} catch {
		/* the renderer messaging service may not be populated yet */
	}

	// Attach the workbench notebook model listeners so cell edits, moves,
	// language/mime/metadata changes and output events reach the ext host.
	BindNotebookModels();
};

/**
 * Dispose every bound workbench model listener and clear the mirror so a later
 * bridge session starts from empty notebook state.
 */
export const ResetNotebooksSession = (): void => {
	for (const Binding of NotebookModelBindings.values()) {
		try {
			Binding.dispose();
		} catch {
			/* swallow - the workbench model listener may already be disposed */
		}
	}

	NotebookModelBindings.clear();

	BoundEditors = new WeakSet<object>();

	BoundNotebookModels = new WeakMap<object, NotebookModelBinding>();

	OpenedNotebooks.clear();

	NotebookModelEventsHooked = false;

	NotebookModelResolverHooked = false;

	NotebookModelServicesReadyHooked = false;

	NotebookModelOpenedHooked = false;
};
