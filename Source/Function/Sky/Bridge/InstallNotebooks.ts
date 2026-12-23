import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { TauriInvoke } from "../../Polyfill/Tauri.js";

import { ToMountain } from "./Diagnostic.js";

import { Relay } from "./Relay.js";

/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks.ts: notebook lifecycle bridge from Mountain to Sky
 *
 * @module Sky/Bridge/InstallNotebooks
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: registers handlers for
 *   `sky://notebook/opened`, `sky://notebook/closed`,
 *   `sky://notebook/cell-status-bar`,
 *   `sky://notebook/editor-properties-changed` and
 *   `sky://notebook/document-changed`, plus the kernel lifecycle channels
 *   `sky://notebook/kernel-registered`, `sky://notebook/kernel-updated`,
 *   `sky://notebook/kernel-removed` and `sky://notebook/kernel-affinity`,
 *   and awaits each `Register` call.
 * - `MUST` relay each payload as a `cel:notebook:*` DOM `CustomEvent`
 *   (`cel:notebook:opened`, `cel:notebook:closed`,
 *   `cel:notebook:cell-status-bar`) so Sky-side views can mirror notebook
 *   document, close and per-cell status-bar state.
 * - `MUST` install one `cel:notebook:close` DOM listener that forwards
 *   `{ uri }` to Mountain's `sky:notebook:closed` IPC command (the
 *   `MainThreadNotebooks` close effect evicts the document, its editors and
 *   its executions and emits `sky://notebook/closed` back). A missing Tauri
 *   invoke or a failed command is reported through `ToMountain` and swallowed.
 * - `MUST` drive the workbench notebook service exposed on
 *   `__CEL_SERVICES__` (`Notebook`/`NotebookService` = `INotebookService`,
 *   `NotebookEditor`/`NotebookEditorService` = `INotebookEditorService`,
 *   `NotebookModelResolver`/`NotebookEditorModelResolverService` =
 *   `INotebookEditorModelResolverService`, `NotebookRendererMessaging`/
 *   `NotebookRendererMessagingService` = `INotebookRendererMessagingService`):
 *   on `sky://notebook/opened` it resolves the live notebook text model and
 *   matching editor ids and dispatches `cel:notebook:bound` with `{ uri,
 *   viewType, model, editorIds }`; `onShouldPostMessage` from the renderer
 *   messaging service forwards `{ editorId, rendererId, message }` through the
 *   same `sky:notebook:postRendererMessage` command as the DOM event.
 * - `MUST` forward notebook editor properties and document changes to Cocoon:
 *   `sky://notebook/editor-properties-changed` (and workbench
 *   `INotebookEditor.onDidChangeSelection`/`onDidChangeVisibleRanges`
 *   listeners attached on bind) becomes `cocoon:notify`
 *   `ExtHostNotebookEditors$acceptEditorPropertiesChanged` with `[editorId,
 *   { selections?: { selections }, visibleRanges?: { ranges } }]` and, when a
 *   numeric `viewColumn` is present, `ExtHostNotebookEditors$acceptEditorViewColumns`
 *   with `[{ [editorId]: viewColumn }]`; `sky://notebook/document-changed`
 *   becomes `cocoon:notify` `ExtHostNotebookDocuments$acceptModelChanged`
 *   with `[uri, { value: { rawEvents, versionId } }, dirty, metadata]`.
 *   State machine: `NotebookEditorOpened` -> `PropertiesChanged` ->
 *   `Notified`; both channels also relay as
 *   `cel:notebook:editor-properties-changed`/`cel:notebook:document-changed`
 *   DOM events.
 * - `MUST` drive notebook kernels through the workbench
 *   `INotebookKernelService` exposed as
 *   `__CEL_SERVICES__.NotebookKernel`/`NotebookKernelService`:
 *   `sky://notebook/kernel-registered` registers a kernel (metadata: id,
 *   notebookType/viewType, label, description, detail, supportedLanguages,
 *   supportsInterrupt, supportsExecutionOrder, hasVariableProvider,
 *   extensionId, extensionLocation, preloads), `kernel-updated` merges the
 *   changed fields and fires `onDidChange`, `kernel-removed` disposes the
 *   registration, and `kernel-affinity` applies
 *   `updateKernelNotebookAffinity`. The kernel's
 *   `executeNotebookCellsRequest`/`cancelNotebookCellExecution` call
 *   `cocoon:request` `ExtHostNotebookKernels$executeCells`/`$cancelCells`
 *   with `[handle, uri, handles]`; workbench selection from
 *   `onDidChangeSelectedNotebooks` is forwarded as `cocoon:notify`
 *   `ExtHostNotebookKernels$acceptNotebookAssociation`. State machine:
 *   `KernelRegistered` -> `Selected` -> `ExecuteRequested` ->
 *   `OutputApplied` -> `Cancelled` (`cel:notebook:kernel-state`).
 * - `MUST` project kind 8 (`Output`) and kind 9 (`OutputItem`) raw events
 *   from `sky://notebook/document-changed` onto the live workbench notebook
 *   model (`INotebookService.getNotebookTextModel`, `applyEdits` with
 *   `editType: 2`/`7` and `VSBuffer` output data) before forwarding the same
 *   change to Cocoon.
 * - `MUST` forward workbench notebook model edits to Cocoon: workbench
 *   `INotebookService` models (`onDidAddNotebookDocument` plus a scan of
 *   `getNotebookTextModels()` at install and on `cel:services-ready`) get an
 *   `onDidChangeContent` listener that converts raw events to the ext-host
 *   `NotebookCellsChangedEventDto` shapes and sends `cocoon:notify`
 *   `ExtHostNotebookDocuments$acceptModelChanged` with `[uri, { value:
 *   { rawEvents, versionId } }, dirty, metadata?]`. Kinds 1 (`ModelChange`,
 *   cells mapped to `NotebookCellDto`), 2 (`Move`), 5
 *   (`ChangeCellLanguage`), 7 (`ChangeCellMetadata`), 10
 *   (`ChangeCellContent`), 12 (`ChangeCellInternalMetadata`) and 13
 *   (`ChangeCellMime`) are forwarded; kind 11 (`ChangeDocumentMetadata`)
 *   becomes the trailing `metadata` argument; kinds 6 (`Initialize`), 8/9
 *   (outputs owned by Mountain's `sky://notebook/document-changed`) and 100
 *   (`Unknown`) are skipped. `versionId` is the workbench model version and
 *   `dirty` comes from `NotebookModelResolver.isDirty(uri)` (falling back to
 *   `true`); resolver `onDidChangeDirty`/`onDidSaveNotebook` mirror
 *   `$acceptDirtyStateChanged`/`$acceptModelSaved` for bound URIs. State
 *   machine per model: `Opened` -> `Edited` -> `ChangedNotified`; invariant:
 *   no lost edits (attach at model add, full-cell `ModelChange` resync when a
 *   model is bound at `versionId > 0`, and on any conversion failure).
 * - `MUST` forward notebook UI requests through the Mountain IPC commands
 *   (which call the Cocoon reverse routes): `cel:notebook:save` ->
 *   `DispatchFrontendCommand` `trySaveNotebook` with `[uri]` (Mountain
 *   serializes the stored document through `ExtHostNotebook$notebookToData`
 *   and sends the real bytes to `sky://workspace/save`);
 *   `cel:notebook:kernel-source-actions` -> `sky:notebook:provideKernelSourceActions`
 *   (`ExtHostNotebookKernels$provideKernelSourceActions`), answering with
 *   `cel:notebook:kernel-source-actions-result` `{ handle, actions }`;
 *   `cel:notebook:variables` -> `sky:notebook:provideVariables`
 *   (`ExtHostNotebookKernels$provideVariables`), answering with
 *   `cel:notebook:variables-result` `{ handle, notebookUri, requestId,
 *   variables }`; `cel:notebook:post-renderer-message` ->
 *   `sky:notebook:postRendererMessage`
 *   (`ExtHostNotebookRenderers$postRendererMessage`); and
 *   `cel:notebook:kernel-message` -> `cocoon:notify`
 *   `ExtHostNotebookKernels$acceptKernelMessageFromRenderer`.
 * - `MUST NOT` throw when a DOM event or Tauri invoke is unavailable.
 *
 * ## Limits
 *
 * - The workbench notebook services are resolved lazily from
 *   `__CEL_SERVICES__`; before `Rest`'s `CELExposeAccessor` has populated the
 *   bag (or in a host without notebook contributions) `cel:notebook:bound`
 *   reports `model: false` and `editorIds: []`, and the DOM mirror is the only
 *   notebook surface.
 * - Save/close requests carry a notebook URI as `detail.uri` (string or URI
 *   components); an empty URI is ignored. `cel:notebook:save` only logs a
 *   failure when the `trySaveNotebook` effect explicitly answers `false`.
 * - Kernel source actions/variables pulls are keyed by the extension-host
 *   kernel/provider handle; Sky must obtain the handle from the notebook
 *   opened/bound payload or `cocoon:request` first. Variables arrive in the
 *   Mountain reply only after the ext host streams them through
 *   `receiveVariable`; a missing/unknown handle answers `[]`.
 * - Serializer bytes, cell status-bar provider pulls and output normalization
 *   live in Mountain (`MainThreadNotebooks`) and Cocoon (`Reverse`); this
 *   module never reads files or calls the extension host directly.
 * - Mountain emits editor properties only when an editor opens
 *   (`tryShowNotebookDocument`); workbench selection/visible-range changes are
 *   sent by the `INotebookEditor` listeners attached here.
 *   `ExtHostNotebookEditors$acceptEditorPropertiesChanged` accepts only
 *   `selections`/`visibleRanges`; `options` has no ext-host properties-changed
 *   field and `viewColumn` is forwarded through `$acceptEditorViewColumns`.
 * - Kernel registration and selection are workbench-owned: Mountain stores
 *   only kernel DTOs and affinity, so `sky://notebook/kernel-*` carries
 *   metadata rather than a selected handle. Without `INotebookKernelService`
 *   (or before `cel:services-ready`) the kernel mirror stays in memory and
 *   registers later; output projection needs `__CEL_SERVICES__.VSBuffer` and
 *   skips when the model is absent or `applyEdits` throws (the Cocoon forward
 *   still runs).
 * - Workbench cell edits are forwarded from the `onDidChangeContent` listener
 *   attached to each workbench notebook model; raw events of kinds 8/9
 *   (outputs) are not forwarded here because Mountain's
 *   `sky://notebook/document-changed` projection and the kernel bridge own
 *   them. Edits made before the listener attaches are resynchronized with a
 *   full-cell `ModelChange` only when the ext host already knows the document
 *   (`sky://notebook/opened` was observed); a workbench model created without
 *   an opened event forwards only edits seen after attach. The workbench
 *   model `versionId` is 0-based while Mountain's stored document starts at
 *   version 1, so the ext-host document version may not advance on the first
 *   forwarded edit; `versionId` is passed through unchanged.
 * - `sky://notebook/editor-properties-changed`,
 *   `sky://notebook/document-changed` and the four
 *   `sky://notebook/kernel-*` channels register with their literal wire names
 *   (the Common/Wind `SkyEvent` mirrors and `SkyChannels` rows carry the same
 *   wires); literals keep listener registration working before Wind's
 *   generated `Target/IPC/SkyEvent.js` is rebuilt and stay visible to the
 *   Maintain SkyChannel extractor.
 * - The runtime constants come from Wind's built `Target/IPC/SkyEvent.js`,
 *   which must be regenerated from `Source/IPC/SkyEvent.ts` (Maintain codegen)
 *   before the `Notebook*` constants exist in a shipped bundle; the checked-in
 *   Target artifact is not edited here.
 *
 * Because: Mountain emits notebook open/close/status-bar state and Sky owns
 * the DOM and workbench notebook surface; one small installer keeps the
 * lifecycle channels, the workbench-service binding and the save/pull/message
 * requests in one place.
 */

/** Resolves the live `__CEL_SERVICES__` bag, or `undefined` when absent. */
const Services = (): any => {
	try {
		return (globalThis as any).__CEL_SERVICES__;
	} catch {
		return undefined;
	}
};

/** Sends one `{ uri }` close request to Mountain's notebook close effect. */
const CloseNotebook = async (URI: unknown): Promise<void> => {
	const UriValue =
		typeof URI === "string"
			? URI
			: URI && typeof URI === "object"
				? URI
				: "";

	if (!UriValue) return;

	try {
		const Call = TauriInvoke();

		if (!Call) return;

		await Call("MountainIPCInvoke", {
			method: "sky:notebook:closed",

			params: [{ uri: UriValue }],
		});
	} catch (Error) {
		ToMountain(
			"sky-bridge",

			`[Sky:Notebooks] close request failed for ${String(UriValue)}: ${Error instanceof Error ? Error.message : String(Error)}`,
		);
	}
};

/** Sends one `MountainIPCInvoke` call and resolves `undefined` on failure. */
const InvokeMountain = async (
	Method: string,

	Params: unknown[],
): Promise<any> => {
	try {
		const Call = TauriInvoke();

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
		const Call = TauriInvoke();

		if (typeof Call !== "function") return;

		await Call("MountainIPCInvoke", {
			method: "cocoon:notify",

			params: [Method, Payload],
		});
	} catch {
		/* best-effort reverse notification */
	}
};

/** Runs one Mountain Track effect through `DispatchFrontendCommand`. */
const DispatchEffect = async (
	Command: string,

	Argument: unknown,
): Promise<any> => {
	try {
		const Call = TauriInvoke();

		if (typeof Call !== "function") return undefined;

		return await Call("DispatchFrontendCommand", {
			Argument,

			Command,

			argument: Argument,

			command: Command,
		});
	} catch {
		return undefined;
	}
};

/** Dispatches one custom DOM event when a window is available. */
const DispatchDom = (Name: string, Detail: unknown): void => {
	try {
		if (typeof window !== "undefined" && window.dispatchEvent) {
			window.dispatchEvent(new CustomEvent(Name, { detail: Detail }));
		}
	} catch {
		/* DOM mirror is best-effort */
	}
};

/** Workbench notebook editors that already have property listeners attached. */
const BoundEditors = new WeakSet<object>();

/** Notebooks announced through `sky://notebook/opened`, keyed by URI text. */
const OpenedNotebooks = new Map<string, { uri: unknown; viewType: string }>();

/** Normalizes cell-range lists (`{ start, end }`) from arrays or envelopes. */
const RangeListOf = (Value: unknown): any[] => {
	const Source = Array.isArray(Value)
		? Value
		: Array.isArray((Value as any)?.selections)
			? (Value as any).selections
			: Array.isArray((Value as any)?.ranges)
				? (Value as any).ranges
				: [];

	return Source.map((Each: any) => {
		if (
			Each &&
			typeof Each === "object" &&
			typeof Each.start === "number" &&
			typeof Each.end === "number"
		) {
			return { start: Each.start, end: Each.end };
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

/** Forwards one editor-properties snapshot to Cocoon. */
const ForwardEditorProperties = (
	Payload: any,
	EditorIdOverride?: string,
): void => {
	try {
		const EditorId = String(
			EditorIdOverride ?? Payload?.editorId ?? Payload?.id ?? "",
		);

		if (!EditorId) return;

		const Data = PropertiesDataOf(Payload);

		if (Data.selections || Data.visibleRanges) {
			void NotifyCocoon(
				"ExtHostNotebookEditors$acceptEditorPropertiesChanged",

				[EditorId, Data],
			);
		}

		const ViewColumn = Payload?.viewColumn;

		if (typeof ViewColumn === "number" && Number.isFinite(ViewColumn)) {
			void NotifyCocoon(
				"ExtHostNotebookEditors$acceptEditorViewColumns",

				[{ [EditorId]: ViewColumn }],
			);
		}
	} catch (Error) {
		ToMountain(
			"sky-bridge",

			`[Sky:Notebooks] editor properties forward failed: ${Error instanceof Error ? Error.message : String(Error)}`,
		);
	}
};

/**
 * Attaches selection/visible-range senders to one workbench notebook editor so
 * workbench changes reach the extension host without a Mountain round-trip.
 */
const BindEditor = (Editor: any, EditorId: string): void => {
	try {
		if (!Editor || typeof Editor !== "object" || BoundEditors.has(Editor)) {
			return;
		}

		BoundEditors.add(Editor);

		const Send = (Kind: "selections" | "visibleRanges"): void => {
			try {
				const Payload: any = { editorId: EditorId };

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

				ForwardEditorProperties(Payload);

				DispatchDom("cel:notebook:editor-properties-changed", Payload);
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
const UriText = (Uri: unknown): string => {
	if (typeof Uri === "string") return Uri;

	if (!Uri || typeof Uri !== "object") return "";

	const Value = Uri as any;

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
const ReviveUri = (Uri: unknown): unknown => {
	const URI = Services()?.URI;

	if (!URI) return Uri;

	try {
		if (typeof URI.revive === "function") return URI.revive(Uri);

		if (typeof URI.parse === "function") {
			const Text = UriText(Uri);

			return Text ? URI.parse(Text) : Uri;
		}
	} catch {
		/* fall through to the raw payload */
	}

	return Uri;
};

/**
 * Resolves the workbench notebook model/editor state for one opened notebook
 * URI through the exposed `INotebookService` and `INotebookEditorService`.
 */
const ResolveNotebookContext = (
	Uri: unknown,
): { editorIds: string[]; model: boolean } => {
	const Bag = Services();

	const Notebook = Bag?.Notebook ?? Bag?.NotebookService;

	const Editors = Bag?.NotebookEditor ?? Bag?.NotebookEditorService;

	const Target = UriText(Uri);

	const EditorIds: string[] = [];

	try {
		const List = Editors?.listNotebookEditors?.();

		if (Array.isArray(List)) {
			for (const Editor of List) {
				const EditorUri = UriText(
					Editor?.getViewModel?.()?.notebookDocument?.uri,
				);

				if (
					EditorUri &&
					Target &&
					(EditorUri === Target ||
						EditorUri.endsWith(Target) ||
						Target.endsWith(EditorUri))
				) {
					const Id = Editor?.getId?.();

					if (typeof Id === "string" && Id.length > 0) {
						EditorIds.push(Id);

						BindEditor(Editor, Id);
					}
				}
			}
		}
	} catch {
		/* the editor service may not be populated yet */
	}

	let Model = false;

	try {
		Model = Boolean(
			Notebook?.getNotebookTextModel?.(ReviveUri(Uri)),
		);
	} catch {
		Model = false;
	}

	return { editorIds: EditorIds, model: Model };
};

// ===== Wave 15: notebook kernel channels and execution bridge (task-145) =====
//
// ## Contract
//
// - `MUST` consume `sky://notebook/kernel-registered`,
//   `sky://notebook/kernel-updated`, `sky://notebook/kernel-removed` and
//   `sky://notebook/kernel-affinity`, mirror each Mountain kernel by its
//   handle, and register a workbench kernel through
//   `INotebookKernelService.registerKernel` (exposed as
//   `__CEL_SERVICES__.NotebookKernel`/`NotebookKernelService`).
// - `MUST` build the kernel metadata from the Mountain payload: `id`,
//   `viewType` (`notebookType`), `label`, `description`, `detail`,
//   `supportedLanguages` (falling back to `ILanguageService`'s registered
//   ids), `implementsInterrupt` (`supportsInterrupt`), `implementsExecutionOrder`
//   (`supportsExecutionOrder`), `hasVariableProvider`, `extension`,
//   `localResourceRoot` (`extensionLocation`), `preloadUris`/`preloadProvides`
//   (`preloads`) and `onDidChange` (fired with the changed-field flags on
//   `kernel-updated`).
// - `MUST` make `executeNotebookCellsRequest(uri, handles)` call
//   `cocoon:request` `ExtHostNotebookKernels$executeCells` and
//   `cancelNotebookCellExecution(uri, handles)` call
//   `ExtHostNotebookKernels$cancelCells` with `[handle, uri, handles]`.
// - `MUST` forward workbench kernel selection from
//   `INotebookKernelService.onDidChangeSelectedNotebooks` to Cocoon's
//   `ExtHostNotebookKernels$acceptNotebookAssociation` notification and apply
//   `kernel-affinity` through `updateKernelNotebookAffinity`; a
//   `cel:notebook:select-kernel` DOM event and
//   `window.__CEL_NOTEBOOK_KERNELS__.select` select a kernel for a notebook.
// - `MUST` apply kind 8 (`Output`) and kind 9 (`OutputItem`) `rawEvents` from
//   `sky://notebook/document-changed` to the workbench notebook text model
//   (`INotebookService.getNotebookTextModel`, `applyEdits` with
//   `editType: 2`/`7`) before forwarding the change to Cocoon.
// - State machine: `KernelRegistered` (kernel registered) -> `Selected`
//   (workbench selection) -> `ExecuteRequested` (execute call) ->
//   `OutputApplied` (kind 8/9 rawEvents applied) -> `Cancelled` (cancel call);
//   every transition dispatches `cel:notebook:kernel-state`.
//
// ## Limits
//
// - Kernel registration and selection are workbench-owned; Mountain keeps
//   only the kernel DTOs and their affinity map, so `sky://notebook/kernel-*`
//   carries metadata rather than a selected handle. Without
//   `INotebookKernelService` (or before `cel:services-ready` populates
//   `__CEL_SERVICES__`) the mirror stays in memory and is registered on the
//   next `cel:services-ready`.
// - Output application only handles `rawEvents` kinds 8/9 and needs
//   `__CEL_SERVICES__.VSBuffer`; other raw-event kinds are left to Cocoon's
//   `ExtHostNotebookDocuments$acceptModelChanged` forwarding (and the
//   workbench-to-ext-host model listeners in this installer). When the model
//   is missing or `applyEdits` throws, the failure is logged and the Cocoon
//   forward still runs.
// - The kernel channels register with their literal wire names (matching the
//   Common/Wind `SkyEvent` variants and `SkyChannels` rows) so listeners work
//   before Wind's generated `Target/IPC/SkyEvent.js` is rebuilt.

/** Mountain kernel handles mirrored from the `sky://notebook/kernel-*` channels. */
interface NotebookKernelMirror {
	handle: string;

	data: any;

	kernel?: any;

	registration?: { dispose?: () => void };

	emitter?: {
		event: (Listener: (Event: any) => void) => { dispose: () => void };
		fire: (Event: any) => void;
	};

	state?: string;

	affinityUris?: Map<string, unknown>;
}

/** Registered kernels keyed by Mountain handle. */
const NotebookKernels = new Map<string, NotebookKernelMirror>();

/** Selected kernel handle keyed by notebook URI text. */
const SelectedNotebookKernels = new Map<string, string>();

/** Current state-machine value keyed by kernel handle. */
const NotebookKernelStates = new Map<string, string>();

/** Resolves the workbench `INotebookKernelService`, or `undefined`. */
const KernelService = (): any =>
	Services()?.NotebookKernel ?? Services()?.NotebookKernelService;

/** Revives a URI string or component record into a workbench `URI`. */
const ReviveNotebookUri = (Uri: unknown): unknown => {
	if (typeof Uri === "string") {
		const URI = Services()?.URI;

		if (URI && typeof URI.parse === "function") {
			try {
				return URI.parse(Uri);
			} catch {
				return Uri;
			}
		}

		return Uri;
	}

	return ReviveUri(Uri);
};

/** Converts a Mountain handle string into the numeric handle the ext host expects. */
const KernelHandleValue = (Handle: string): number | string => {
	const Text = String(Handle ?? "");

	return /^\d+$/.test(Text) ? Number(Text) : Text;
};

/** Reads the kernel handle from a flat or `{ kernel }` payload. */
const KernelHandleOf = (Payload: any): string => {
	const Source =
		Payload?.kernel && typeof Payload.kernel === "object"
			? Payload.kernel
			: Payload;

	const Handle =
		Payload?.handle ??
		Payload?.kernelHandle ??
		Source?.handle ??
		Source?.kernelHandle;

	return Handle === undefined || Handle === null ? "" : String(Handle);
};

/** Normalizes a kernel payload into the mirrored DTO. */
const KernelDataOf = (Payload: any, Handle: string): any => {
	const Source =
		Payload?.kernel && typeof Payload.kernel === "object"
			? Payload.kernel
			: Payload;

	const Data: any =
		Source && typeof Source === "object" && !Array.isArray(Source)
			? { ...Source }
			: {};

	if (Data.handle === undefined) Data.handle = Handle;

	return Data;
};

/** Returns the workbench kernel id for a mirrored DTO. */
const KernelIdOf = (Data: any, Handle: string): string => {
	const Id = Data?.id ?? Data?.controllerId ?? Data?.kernelId;

	return Id === undefined || Id === null || Id === ""
		? `sky-notebook-kernel-${Handle}`
		: String(Id);
};

/** Normalizes an extension id (string or identifier record) for kernel metadata. */
const KernelExtensionOf = (Value: any): any => {
	if (typeof Value === "string") {
		return { _lower: Value.toLowerCase(), value: Value };
	}

	if (
		Value &&
		typeof Value === "object" &&
		typeof Value.value === "string" &&
		Value._lower === undefined
	) {
		return { ...Value, _lower: Value.value.toLowerCase() };
	}

	return Value;
};

/** Reads the registered language ids from the exposed `ILanguageService`. */
const KernelLanguages = (): string[] => {
	try {
		const Languages = Services()?.Languages as any;

		if (
			Languages &&
			typeof Languages.getRegisteredLanguageIds === "function"
		) {
			const Ids = Languages.getRegisteredLanguageIds();

			if (Array.isArray(Ids)) {
				const Filtered = Ids.filter(
					(Each: any) =>
						typeof Each === "string" && Each.length > 0,
				);

				if (Filtered.length > 0) return Filtered;
			}
		}
	} catch {
		/* fall through to the wildcard language */
	}

	return ["*"];
};

/** Resolves `supportedLanguages`, defaulting to the workbench language ids. */
const KernelSupportedLanguages = (Data: any): string[] => {
	const Declared = Array.isArray(Data?.supportedLanguages)
		? Data.supportedLanguages.filter(
				(Each: any) => typeof Each === "string" && Each.length > 0,
			)
		: [];

	return Declared.length > 0 ? Declared : KernelLanguages();
};

/** Sends one `cocoon:request` and resolves `undefined` when unavailable. */
const CocoonRequest = async (
	Method: string,
	Payload: unknown,
): Promise<unknown> => {
	try {
		const Call = TauriInvoke();

		if (typeof Call !== "function") return undefined;

		return await Call("MountainIPCInvoke", {
			method: "cocoon:request",

			params: [Method, Payload],
		});
	} catch {
		return undefined;
	}
};

/** Creates the minimal `Emitter`-like `onDidChange` source for one kernel. */
const CreateKernelEmitter = (): {
	event: (Listener: (Event: any) => void) => { dispose: () => void };
	fire: (Event: any) => void;
} => {
	const Listeners = new Set<(Event: any) => void>();

	return {
		event: (Listener) => {
			Listeners.add(Listener);

			return {
				dispose: () => {
					Listeners.delete(Listener);
				},
			};
		},

		fire: (Event) => {
			for (const Listener of Array.from(Listeners)) {
				try {
					Listener(Event);
				} catch {
					/* one bad listener must not break the kernel */
				}
			}
		},
	};
};

/** Decodes a base64 string into bytes, or `undefined` when invalid. */
const DecodeBase64 = (Text: string): Uint8Array | undefined => {
	try {
		const Binary = atob(Text.replace(/\s+/g, ""));

		const Bytes = new Uint8Array(Binary.length);

		for (let Index = 0; Index < Binary.length; Index++) {
			Bytes[Index] = Binary.charCodeAt(Index);
		}

		return Bytes;
	} catch {
		return undefined;
	}
};

/** Whether `Text` looks like padded standard base64. */
const LooksBase64 = (Text: string): boolean => {
	const Compact = Text.replace(/\s+/g, "");

	return (
		Compact.length > 0 &&
		Compact.length % 4 === 0 &&
		/^[A-Za-z0-9+/]+={0,2}$/.test(Compact)
	);
};

/** Extracts bytes from a base64 string, byte array, numeric map or buffer envelope. */
const BytesOf = (Value: any, Depth = 0): Uint8Array | undefined => {
	if (Value === undefined || Value === null || Depth > 5) return undefined;

	if (typeof Value === "string") {
		if (LooksBase64(Value)) {
			const Decoded = DecodeBase64(Value);

			if (Decoded) return Decoded;
		}

		try {
			return new TextEncoder().encode(Value);
		} catch {
			return undefined;
		}
	}

	if (Value instanceof Uint8Array) return Value;

	if (Value instanceof ArrayBuffer) return new Uint8Array(Value);

	if (Array.isArray(Value)) {
		if (
			Value.length > 0 &&
			Value.every((Each: any) => typeof Each === "number")
		) {
			return Uint8Array.from(
				Value.map((Each: number) => Each & 0xff),
			);
		}

		return undefined;
	}

	if (typeof Value === "object") {
		if (Value.buffer instanceof ArrayBuffer) {
			const Offset =
				typeof Value.byteOffset === "number" ? Value.byteOffset : 0;

			const Length =
				typeof Value.byteLength === "number"
					? Value.byteLength
					: Value.buffer.byteLength - Offset;

			return new Uint8Array(Value.buffer, Offset, Length);
		}

		if (Value.buffer instanceof Uint8Array) return Value.buffer;

		const Keys = Object.keys(Value);

		if (Keys.length > 0 && Keys.every((Key) => /^\d+$/.test(Key))) {
			const Maximum = Math.max(...Keys.map((Key) => Number(Key)));

			const Bytes = new Uint8Array(Maximum + 1);

			for (const Key of Keys) {
				Bytes[Number(Key)] = Number(Value[Key]) & 0xff;
			}

			return Bytes;
		}

		for (const Key of [
			"valueBytes",
			"ValueBytes",
			"bytes",
			"base64",
			"data",
			"value",
			"Value",
			"buffer",
		]) {
			if (Value[Key] !== undefined) {
				const Inner = BytesOf(Value[Key], Depth + 1);

				if (Inner) return Inner;
			}
		}
	}

	return undefined;
};

/** Wraps bytes in the workbench `VSBuffer` class, or `undefined`. */
const BufferOf = (Value: any): any => {
	const VSBuffer = Services()?.VSBuffer;

	if (!VSBuffer) return undefined;

	const Bytes = BytesOf(Value);

	if (!Bytes) return undefined;

	try {
		if (typeof VSBuffer.wrap === "function") {
			return VSBuffer.wrap(Bytes);
		}

		if (typeof VSBuffer.fromString === "function") {
			return VSBuffer.fromString(new TextDecoder().decode(Bytes));
		}
	} catch {
		/* fall through to no buffer */
	}

	return undefined;
};

/** Normalizes one output item into the workbench `{ mime, data }` shape. */
const NormalizeOutputItemOf = (Item: any): any => {
	if (!Item || typeof Item !== "object") return undefined;

	const Data = BufferOf(
		Item.valueBytes ??
			Item.ValueBytes ??
			Item.value ??
			Item.Value ??
			Item.data,
	);

	if (!Data) return undefined;

	const Mime = Item.mime ?? Item.mimeType ?? "";

	return {
		data: Data,

		mime: typeof Mime === "string" ? Mime : String(Mime ?? ""),
	};
};

/** Normalizes one output DTO into the workbench `{ outputId, metadata, outputs }` shape. */
const NormalizeOutputOf = (Output: any): any => {
	if (!Output || typeof Output !== "object") return undefined;

	const RawItems = Array.isArray(Output.items)
		? Output.items
		: Array.isArray(Output.outputs)
			? Output.outputs
			: [];

	const Normalized: any = {
		outputs: RawItems.map(NormalizeOutputItemOf).filter(Boolean),
	};

	const OutputId = Output.outputId ?? Output.id;

	if (OutputId !== undefined && OutputId !== null) {
		Normalized.outputId = OutputId;
	}

	if (Output.metadata !== undefined) {
		Normalized.metadata = Output.metadata;
	}

	return Normalized;
};

/** Resolves the live workbench notebook text model for `Uri`. */
const NotebookModelFor = (Uri: unknown): any => {
	const Bag = Services();

	const Notebook = Bag?.Notebook ?? Bag?.NotebookService;

	const Target = UriText(Uri);

	try {
		const Model = Notebook?.getNotebookTextModel?.(ReviveNotebookUri(Uri));

		if (Model) return Model;
	} catch {
		/* fall through to the registry scan */
	}

	try {
		const Models = Notebook?.getNotebookTextModels?.();

		if (Array.isArray(Models) && Target) {
			for (const Model of Models) {
				const Text = UriText(Model?.uri);

				if (
					Text &&
					(Text === Target ||
						Text.endsWith(Target) ||
						Target.endsWith(Text))
				) {
					return Model;
				}
			}
		}
	} catch {
		/* the notebook service may not be populated yet */
	}

	return undefined;
};

/** Resolves the selected kernel handle for `Uri`, tolerating URI shape drift. */
const SelectedKernelFor = (Uri: unknown): string | undefined => {
	const Target = UriText(Uri);

	if (!Target) return undefined;

	const Direct = SelectedNotebookKernels.get(Target);

	if (Direct) return Direct;

	for (const [Key, Handle] of SelectedNotebookKernels) {
		if (
			Key &&
			(Key === Target ||
				Key.endsWith(Target) ||
				Target.endsWith(Key))
		) {
			return Handle;
		}
	}

	return undefined;
};

/**
 * Applies kind 8 (`Output`) and kind 9 (`OutputItem`) raw events from
 * `sky://notebook/document-changed` to the workbench notebook model.
 */
const ApplyNotebookOutputEvents = (Uri: unknown, RawEvents: any[]): boolean => {
	if (!Array.isArray(RawEvents) || RawEvents.length === 0) return false;

	if (!Services()?.VSBuffer) return false;

	const Edits: any[] = [];

	for (const Event of RawEvents) {
		if (!Event || typeof Event !== "object") continue;

		const Kind = Event.kind;

		if (Kind === 8) {
			if (!Array.isArray(Event.outputs)) continue;

			const Index =
				typeof Event.index === "number" ? Event.index : undefined;

			if (Index === undefined) continue;

			const Outputs = Event.outputs
				.map(NormalizeOutputOf)
				.filter(Boolean);

			if (
				Event.outputs.length > 0 &&
				!Outputs.some(
					(Each: any) =>
						Array.isArray(Each?.outputs) &&
						Each.outputs.length > 0,
				)
			) {
				continue;
			}

			Edits.push({
				append: Boolean(Event.append),

				editType: 2,

				index: Index,

				outputs: Outputs,
			});
		} else if (Kind === 9) {
			const RawItems = Array.isArray(Event.outputItems)
				? Event.outputItems
				: Array.isArray(Event.items)
					? Event.items
					: undefined;

			const OutputId = Event.outputId ?? Event.id;

			if (
				!RawItems ||
				OutputId === undefined ||
				OutputId === null
			) {
				continue;
			}

			const Items = RawItems.map(NormalizeOutputItemOf).filter(Boolean);

			if (RawItems.length > 0 && Items.length === 0) continue;

			Edits.push({
				append: Boolean(Event.append),

				editType: 7,

				items: Items,

				outputId: OutputId,
			});
		}
	}

	if (Edits.length === 0) return false;

	const Model = NotebookModelFor(Uri);

	if (!Model || typeof Model.applyEdits !== "function") return false;

	try {
		Model.applyEdits(Edits, true, undefined, () => undefined, undefined, false);

		const Handle = SelectedKernelFor(Uri);

		if (Handle) SetKernelState(Handle, "OutputApplied", { uri: UriText(Uri) });

		return true;
	} catch (Error) {
		ToMountain(
			"sky-bridge",

			`[Sky:Notebooks] applying output rawEvents failed for ${UriText(Uri)}: ${Error instanceof Error ? Error.message : String(Error)}`,
		);

		return false;
	}
};

/** Records a state-machine transition and dispatches `cel:notebook:kernel-state`. */
const SetKernelState = (
	Handle: string,
	State: string,
	Detail?: Record<string, unknown>,
): void => {
	const Entry = NotebookKernels.get(Handle);

	if (Entry) Entry.state = State;

	NotebookKernelStates.set(Handle, State);

	DispatchDom("cel:notebook:kernel-state", {
		...(Detail ?? {}),

		handle: Handle,

		state: State,
	});
};

/** Applies a partial kernel DTO to the live workbench kernel object. */
const UpdateKernelMetadata = (Kernel: any, Data: any, Emitter: any): void => {
	const Changed: Record<string, boolean> = {};

	if (Data?.label !== undefined) {
		Kernel.label = String(Data.label);

		Changed.label = true;
	}

	if (Data?.description !== undefined) {
		Kernel.description = Data.description;

		Changed.description = true;
	}

	if (Data?.detail !== undefined) {
		Kernel.detail = Data.detail;

		Changed.detail = true;
	}

	if (Data?.supportedLanguages !== undefined) {
		Kernel.supportedLanguages = KernelSupportedLanguages(Data);

		Changed.supportedLanguages = true;
	}

	if (Data?.supportsExecutionOrder !== undefined) {
		Kernel.implementsExecutionOrder = Boolean(Data.supportsExecutionOrder);

		Changed.hasExecutionOrder = true;
	}

	if (Data?.supportsInterrupt !== undefined) {
		Kernel.implementsInterrupt = Boolean(Data.supportsInterrupt);

		Changed.hasInterruptHandler = true;
	}

	if (Data?.hasVariableProvider !== undefined) {
		Kernel.hasVariableProvider = Boolean(Data.hasVariableProvider);

		Changed.hasVariableProvider = true;
	}

	if (Data?.notebookType !== undefined) {
		Kernel.viewType = String(Data.notebookType);
	}

	if (Data?.extensionLocation !== undefined) {
		Kernel.localResourceRoot = ReviveNotebookUri(Data.extensionLocation);
	}

	if (Data?.preloads !== undefined) {
		const Preloads = Array.isArray(Data.preloads) ? Data.preloads : [];

		Kernel.preloadUris = Preloads.map((Each: any) =>
			ReviveNotebookUri(Each?.uri ?? Each),
		).filter((Each: any) => Each !== undefined && Each !== null);

		Kernel.preloadProvides = Preloads.flatMap((Each: any) =>
			Array.isArray(Each?.provides) ? Each.provides : [],
		);
	}

	if (Emitter && typeof Emitter.fire === "function") {
		Emitter.fire(Changed);
	}
};

/** Builds the workbench `INotebookKernel` object and its `onDidChange` emitter. */
const BuildKernelObject = (
	Handle: string,
	Data: any,
): { emitter: any; kernel: any } => {
	const Emitter = CreateKernelEmitter();

	const HandleValue = KernelHandleValue(Handle);

	const Preloads = Array.isArray(Data?.preloads) ? Data.preloads : [];

	const Kernel: any = {
		cancelNotebookCellExecution: async (
			Uri: unknown,
			CellHandles: number[],
		): Promise<void> => {
			const Handles = Array.isArray(CellHandles) ? CellHandles : [];

			SetKernelState(Handle, "Cancelled", {
				cells: Handles,

				uri: UriText(Uri),
			});

			await CocoonRequest("ExtHostNotebookKernels$cancelCells", [
				HandleValue,

				UriText(Uri),

				Handles,
			]);
		},

		description: Data?.description,

		detail: Data?.detail,

		executeNotebookCellsRequest: async (
			Uri: unknown,
			CellHandles: number[],
		): Promise<void> => {
			const Handles = Array.isArray(CellHandles) ? CellHandles : [];

			SetKernelState(Handle, "ExecuteRequested", {
				cells: Handles,

				uri: UriText(Uri),
			});

			await CocoonRequest("ExtHostNotebookKernels$executeCells", [
				HandleValue,

				UriText(Uri),

				Handles,
			]);
		},

		extension: KernelExtensionOf(Data?.extensionId),

		hasVariableProvider: Boolean(Data?.hasVariableProvider ?? false),

		id: KernelIdOf(Data, Handle),

		implementsExecutionOrder: Boolean(
			Data?.supportsExecutionOrder ?? Data?.implementsExecutionOrder ?? false,
		),

		implementsInterrupt: Boolean(
			Data?.supportsInterrupt ?? Data?.implementsInterrupt ?? false,
		),

		label: String(Data?.label ?? Data?.id ?? `Notebook Kernel ${Handle}`),

		localResourceRoot: ReviveNotebookUri(
			Data?.extensionLocation ?? Data?.localResourceRoot,
		),

		onDidChange: Emitter.event,

		preloadProvides: Preloads.flatMap((Each: any) =>
			Array.isArray(Each?.provides) ? Each.provides : [],
		),

		preloadUris: Preloads.map((Each: any) =>
			ReviveNotebookUri(Each?.uri ?? Each),
		).filter((Each: any) => Each !== undefined && Each !== null),

		provideVariables: (
			NotebookUri: unknown,
			ParentId: unknown,
			Kind: string,
			Start: number,
		): any => {
			const RequestId = `sky-notebook-variables-${Handle}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

			const KindText = Kind === "indexed" ? "indexed" : "named";

			const StartNumber = typeof Start === "number" ? Start : 0;

			return (async function* () {
				const Result = await InvokeMountain(
					"sky:notebook:provideVariables",
					[
						Handle,

						RequestId,

						UriText(NotebookUri),

						ParentId ?? null,

						KindText,

						StartNumber,
					],
				);

				const Variables = Array.isArray(Result)
					? Result
					: Array.isArray(Result?.value)
						? Result.value
						: [];

				for (const Each of Variables) yield Each;
			})();
		},

		supportedLanguages: KernelSupportedLanguages(Data),

		viewType: String(Data?.notebookType ?? Data?.viewType ?? "*"),
	};

	return { emitter: Emitter, kernel: Kernel };
};

/** Registers a mirrored kernel with `INotebookKernelService` when possible. */
const RegisterKernelMirror = (Handle: string): void => {
	const Entry = NotebookKernels.get(Handle);

	if (!Entry || Entry.kernel) return;

	const Service = KernelService();

	if (!Service || typeof Service.registerKernel !== "function") return;

	try {
		const Built = BuildKernelObject(Handle, Entry.data);

		const Registration = Service.registerKernel(Built.kernel) ?? {
			dispose: () => {},
		};

		Entry.emitter = Built.emitter;

		Entry.kernel = Built.kernel;

		Entry.registration = Registration;

		SetKernelState(Handle, "KernelRegistered", {
			kernelId: Built.kernel.id,
		});

		const Stored =
			Entry.data?.affinities &&
			typeof Entry.data.affinities === "object"
				? Entry.data.affinities
				: {};

		const Known = Entry.affinityUris ?? new Map<string, unknown>();

		const Keys = new Set<string>([
			...Object.keys(Stored),
			...Array.from(Known.keys()),
		]);

		if (
			typeof Service.updateKernelNotebookAffinity === "function" &&
			Keys.size > 0
		) {
			for (const Key of Keys) {
				const Priority = Stored[Key];

				if (typeof Priority !== "number") continue;

				const Uri = Known.get(Key) ?? Key;

				try {
					Service.updateKernelNotebookAffinity(
						Built.kernel,

						ReviveNotebookUri(Uri),

						Priority,
					);
				} catch {
					/* affinity is best-effort */
				}
			}
		}
	} catch (Error) {
		ToMountain(
			"sky-bridge",

			`[Sky:Notebooks] kernel ${Handle} registration failed: ${Error instanceof Error ? Error.message : String(Error)}`,
		);
	}
};

/** Updates a mirrored kernel's metadata, registering it when needed. */
const UpdateKernelMirror = (Handle: string): void => {
	const Entry = NotebookKernels.get(Handle);

	if (!Entry) return;

	if (!Entry.kernel) {
		RegisterKernelMirror(Handle);

		return;
	}

	try {
		UpdateKernelMetadata(Entry.kernel, Entry.data, Entry.emitter);
	} catch (Error) {
		ToMountain(
			"sky-bridge",

			`[Sky:Notebooks] kernel ${Handle} update failed: ${Error instanceof Error ? Error.message : String(Error)}`,
		);
	}
};

/** Disposes one mirrored kernel registration and forgets its state. */
const RemoveKernelMirror = (Handle: string): void => {
	const Entry = NotebookKernels.get(Handle);

	if (!Entry) return;

	try {
		Entry.registration?.dispose?.();
	} catch {
		/* registration disposal is best-effort */
	}

	for (const [Uri, Selected] of Array.from(
		SelectedNotebookKernels.entries(),
	)) {
		if (Selected === Handle) SelectedNotebookKernels.delete(Uri);
	}

	NotebookKernels.delete(Handle);

	NotebookKernelStates.delete(Handle);
};

/** Whether the workbench kernel-selection listener is attached. */
let KernelSelectionBound = false;

/** Subscribes once to `INotebookKernelService.onDidChangeSelectedNotebooks`. */
const BindKernelSelection = (): void => {
	if (KernelSelectionBound) return;

	const Service = KernelService();

	if (
		!Service ||
		typeof Service.onDidChangeSelectedNotebooks !== "function"
	) {
		return;
	}

	KernelSelectionBound = true;

	try {
		Service.onDidChangeSelectedNotebooks((Event: any): void => {
			try {
				const Uri = Event?.notebook;

				const UriKey = UriText(Uri);

				const UriValue = UriKey || Uri;

				const OldId = Event?.oldKernel;

				const NewId = Event?.newKernel;

				for (const [Handle, Entry] of NotebookKernels) {
					const Id =
						Entry.kernel?.id ?? KernelIdOf(Entry.data, Handle);

					if (
						OldId !== undefined &&
						OldId !== null &&
						Id === OldId
					) {
						void NotifyCocoon(
							"ExtHostNotebookKernels$acceptNotebookAssociation",

							[KernelHandleValue(Handle), UriValue, false],
						);

						if (
							UriKey &&
							SelectedNotebookKernels.get(UriKey) === Handle
						) {
							SelectedNotebookKernels.delete(UriKey);
						}

						SetKernelState(Handle, "KernelRegistered", {
							uri: UriKey,
						});
					} else if (
						NewId !== undefined &&
						NewId !== null &&
						Id === NewId
					) {
						void NotifyCocoon(
							"ExtHostNotebookKernels$acceptNotebookAssociation",

							[KernelHandleValue(Handle), UriValue, true],
						);

						if (UriKey) {
							SelectedNotebookKernels.set(UriKey, Handle);
						}

						SetKernelState(Handle, "Selected", { uri: UriKey });
					}
				}

				DispatchDom("cel:notebook:kernel-selected", {
					newKernel: NewId,

					oldKernel: OldId,

					uri: UriValue,
				});
			} catch (Error) {
				ToMountain(
					"sky-bridge",

					`[Sky:Notebooks] kernel selection forward failed: ${Error instanceof Error ? Error.message : String(Error)}`,
				);
			}
		});
	} catch (Error) {
		KernelSelectionBound = false;

		ToMountain(
			"sky-bridge",

			`[Sky:Notebooks] kernel selection listener failed: ${Error instanceof Error ? Error.message : String(Error)}`,
		);
	}
};

/** Attaches the kernel service listeners and registers any pending mirrors. */
const BindKernelService = (): void => {
	BindKernelSelection();

	for (const Handle of Array.from(NotebookKernels.keys())) {
		RegisterKernelMirror(Handle);
	}
};

/** Selects a mirrored kernel for `Uri` through the workbench kernel service. */
const SelectKernel = (Handle: string, Uri: unknown): boolean => {
	const Entry = NotebookKernels.get(Handle);

	const Service = KernelService();

	if (
		!Entry?.kernel ||
		!Service ||
		typeof Service.selectKernelForNotebook !== "function"
	) {
		return false;
	}

	try {
		const Model = NotebookModelFor(Uri);

		const Opened = OpenedNotebooks.get(UriText(Uri));

		const Target = Model ?? {
			notebookType:
				Opened?.viewType || Entry.kernel.viewType || "*",

			uri: ReviveNotebookUri(Uri),
		};

		Service.selectKernelForNotebook(Entry.kernel, Target);

		return true;
	} catch (Error) {
		ToMountain(
			"sky-bridge",

			`[Sky:Notebooks] kernel select failed: ${Error instanceof Error ? Error.message : String(Error)}`,
		);

		return false;
	}
};

try {
	if (typeof window !== "undefined") {
		(window as any).__CEL_NOTEBOOK_KERNELS__ = {
			get: (Handle: unknown) =>
				NotebookKernels.get(String(Handle ?? "")),

			list: () => Array.from(NotebookKernels.values()),

			select: SelectKernel,

			states: NotebookKernelStates,
		};
	}
} catch {
	/* diagnostics only */
}

/**
 * Register the notebook lifecycle channels, the workbench-service binding and
 * the DOM save/pull/message bridges.
 */
export default async (Dependencies: {
	Register: (Channel: string, Handler: (Payload: any) => void) => Promise<void>;
}): Promise<void> => {

	const { Register } = Dependencies;

	await Register(SkyEvent.NotebookOpened, (Payload: any): void => {
		Relay("cel:notebook:opened", Payload);

		try {
			const Uri = Payload?.uri ?? Payload;

			OpenedNotebooks.set(UriText(Uri), {
				uri: Uri,
				viewType: Payload?.viewType ?? "",
			});

			const Context = ResolveNotebookContext(Uri);

			DispatchDom("cel:notebook:bound", {
				editorIds: Context.editorIds,

				model: Context.model,

				uri: Uri,

				viewType: Payload?.viewType ?? "",
			});
		} catch {
			/* binding to the workbench service is best-effort */
		}
	});

	await Register(SkyEvent.NotebookClosed, (Payload: any): void => {
		Relay("cel:notebook:closed", Payload);

		try {
			OpenedNotebooks.delete(UriText(Payload?.uri ?? Payload));
		} catch {
			/* swallow */
		}
	});

	await Register(SkyEvent.NotebookCellStatusBar, (Payload: any): void => {
		Relay("cel:notebook:cell-status-bar", Payload);
	});

	await Register(
		"sky://notebook/editor-properties-changed",

		(Payload: any): void => {
			Relay("cel:notebook:editor-properties-changed", Payload);

			ForwardEditorProperties(Payload);
		},
	);

	await Register(
		"sky://notebook/document-changed",

		(Payload: any): void => {
			Relay("cel:notebook:document-changed", Payload);

			try {
				const Uri = Payload?.uri ?? Payload?.documentUri;

				if (!Uri) return;

				const RawEvents = Array.isArray(Payload?.rawEvents)
					? Payload.rawEvents
					: [];

				if (RawEvents.length === 0) return;

				const VersionId =
					typeof Payload?.versionId === "number"
						? Payload.versionId
						: 0;

				// Wave 15: project output rawEvents onto the live workbench
				// notebook model before forwarding the change to Cocoon.
				try {
					ApplyNotebookOutputEvents(Uri, RawEvents);
				} catch {
					/* model projection is best-effort */
				}

				const Args: any[] = [
					Uri,
					{ value: { rawEvents: RawEvents, versionId: VersionId } },
					Payload?.dirty !== false,
				];

				if (Payload?.metadata !== undefined) {
					Args.push(Payload.metadata);
				}

				void NotifyCocoon(
					"ExtHostNotebookDocuments$acceptModelChanged",
					Args,
				);
			} catch (Error) {
				ToMountain(
					"sky-bridge",

					`[Sky:Notebooks] document change forward failed: ${Error instanceof Error ? Error.message : String(Error)}`,
				);
			}
		},
	);

	// ===== Wave 15: notebook kernel channels (task-145) =====
	// Literal wire names match the Common/Wind `SkyEvent` variants and
	// `SkyChannels` rows and keep registration working before Wind's generated
	// `Target/IPC/SkyEvent.js` is rebuilt.
	await Register(
		"sky://notebook/kernel-registered",

		(Payload: any): void => {
			Relay("cel:notebook:kernel-registered", Payload);

			try {
				const Handle = KernelHandleOf(Payload);

				if (!Handle) return;

				const Data = KernelDataOf(Payload, Handle);

				const Existing = NotebookKernels.get(Handle);

				const Entry: NotebookKernelMirror = Existing ?? {
					data: {},

					handle: Handle,
				};

				Entry.handle = Handle;

				Entry.data = { ...(Existing?.data ?? {}), ...Data };

				if (
					Data.affinities &&
					typeof Data.affinities === "object"
				) {
					const AffinityUris =
						Entry.affinityUris ??
						new Map<string, unknown>();

					for (const Key of Object.keys(Data.affinities)) {
						if (!AffinityUris.has(Key)) {
							AffinityUris.set(Key, Key);
						}
					}

					Entry.affinityUris = AffinityUris;
				}

				NotebookKernels.set(Handle, Entry);

				if (Entry.kernel) {
					UpdateKernelMirror(Handle);
				} else {
					RegisterKernelMirror(Handle);
				}
			} catch (Error) {
				ToMountain(
					"sky-bridge",

					`[Sky:Notebooks] kernel-registered handler failed: ${Error instanceof Error ? Error.message : String(Error)}`,
				);
			}
		},
	);

	await Register(
		"sky://notebook/kernel-updated",

		(Payload: any): void => {
			Relay("cel:notebook:kernel-updated", Payload);

			try {
				const Handle = KernelHandleOf(Payload);

				if (!Handle) return;

				const Data = KernelDataOf(Payload, Handle);

				const Existing = NotebookKernels.get(Handle);

				const Entry: NotebookKernelMirror = Existing ?? {
					data: {},

					handle: Handle,
				};

				Entry.handle = Handle;

				Entry.data = { ...(Existing?.data ?? {}), ...Data };

				NotebookKernels.set(Handle, Entry);

				UpdateKernelMirror(Handle);
			} catch (Error) {
				ToMountain(
					"sky-bridge",

					`[Sky:Notebooks] kernel-updated handler failed: ${Error instanceof Error ? Error.message : String(Error)}`,
				);
			}
		},
	);

	await Register(
		"sky://notebook/kernel-removed",

		(Payload: any): void => {
			Relay("cel:notebook:kernel-removed", Payload);

			try {
				const Handle = KernelHandleOf(Payload);

				if (Handle) RemoveKernelMirror(Handle);
			} catch (Error) {
				ToMountain(
					"sky-bridge",

					`[Sky:Notebooks] kernel-removed handler failed: ${Error instanceof Error ? Error.message : String(Error)}`,
				);
			}
		},
	);

	await Register(
		"sky://notebook/kernel-affinity",

		(Payload: any): void => {
			Relay("cel:notebook:kernel-affinity", Payload);

			try {
				const Handle = KernelHandleOf(Payload);

				if (!Handle) return;

				const Uri = Payload?.uri ?? Payload?.notebookUri;

				const RawPriority = Payload?.priority ?? Payload?.value;

				const Preference =
					typeof RawPriority === "number"
						? RawPriority
						: undefined;

				const Entry = NotebookKernels.get(Handle);

				if (Entry && Uri !== undefined && Uri !== null) {
					const Key = UriText(Uri);

					const AffinityUris =
						Entry.affinityUris ??
						new Map<string, unknown>();

					AffinityUris.set(Key, Uri);

					Entry.affinityUris = AffinityUris;

					const Affinities = {
						...(Entry.data?.affinities &&
						typeof Entry.data.affinities === "object"
							? Entry.data.affinities
							: {}),
					};

					if (Preference === undefined) {
						delete Affinities[Key];
					} else {
						Affinities[Key] = Preference;
					}

					Entry.data.affinities = Affinities;
				}

				const Service = KernelService();

				const Kernel = Entry?.kernel;

				if (
					Kernel &&
					Service &&
					typeof Service.updateKernelNotebookAffinity ===
						"function" &&
					Uri !== undefined &&
					Uri !== null
				) {
					Service.updateKernelNotebookAffinity(
						Kernel,

						ReviveNotebookUri(Uri),

						Preference,
					);
				}
			} catch (Error) {
				ToMountain(
					"sky-bridge",

					`[Sky:Notebooks] kernel-affinity handler failed: ${Error instanceof Error ? Error.message : String(Error)}`,
				);
			}
		},
	);

	// Bind the workbench kernel service once it is available; kernels that
	// arrived before `cel:services-ready` register from the mirror.
	if (typeof window !== "undefined" && window.addEventListener) {
		window.addEventListener("cel:services-ready", () => {
			try {
				BindKernelService();
			} catch {
				/* kernel binding is best-effort */
			}
		});
	}

	try {
		BindKernelService();
	} catch {
		/* the kernel service may not be exposed yet */
	}

	if (typeof document !== "undefined") {
		document.addEventListener(
			"cel:notebook:select-kernel",

			(Event: Event): void => {
				try {
					const Detail = (Event as CustomEvent).detail as any;

					const Handle =
						Detail?.handle ??
						Detail?.kernelHandle ??
						Detail?.id ??
						"";

					const Uri =
						Detail?.uri ??
						Detail?.notebookUri ??
						Detail?.notebook ??
						Detail;

					if (!Handle || !Uri) return;

					SelectKernel(String(Handle), Uri);
				} catch (Error) {
					ToMountain(
						"sky-bridge",

						`[Sky:Notebooks] cel:notebook:select-kernel handler failed: ${Error instanceof Error ? Error.message : String(Error)}`,
					);
				}
			},
		);
	}

	if (typeof document !== "undefined") {
		const OnClose = (Event: Event): void => {
			try {
				const Detail = (Event as CustomEvent).detail as any;

				void CloseNotebook(
					Detail?.uri ??
						Detail?.documentUri ??
						Detail?.URI ??
						Detail,
				);
			} catch (Error) {
				ToMountain(
					"sky-bridge",

					`[Sky:Notebooks] cel:notebook:close handler failed: ${Error instanceof Error ? Error.message : String(Error)}`,
				);
			}
		};

		const OnSave = (Event: Event): void => {
			try {
				const Detail = (Event as CustomEvent).detail as any;

				const Uri =
					Detail?.uri ??
					Detail?.documentUri ??
					Detail?.URI ??
					Detail;

				if (!UriText(Uri)) return;

				void DispatchEffect("trySaveNotebook", [Uri]).then(
					(Result) => {
						if (Result === false) {
							ToMountain(
								"sky-bridge",

								`[Sky:Notebooks] save failed for ${UriText(Uri)}`,
							);
						}
					},
				);
			} catch (Error) {
				ToMountain(
					"sky-bridge",

					`[Sky:Notebooks] cel:notebook:save handler failed: ${Error instanceof Error ? Error.message : String(Error)}`,
				);
			}
		};

		const OnKernelSourceActions = (Event: Event): void => {
			try {
				const Detail = (Event as CustomEvent).detail as any;

				const Handle =
					Detail?.handle ?? Detail?.providerHandle ?? Detail;

				if (
					Handle === undefined ||
					Handle === null ||
					Handle === ""
				) {
					return;
				}

				void InvokeMountain(
					"sky:notebook:provideKernelSourceActions",
					[Handle],
				).then((Result) => {
					const Actions = Array.isArray(Result)
						? Result
						: Array.isArray(Result?.value)
							? Result.value
							: [];

					DispatchDom("cel:notebook:kernel-source-actions-result", {
						actions: Actions,

						handle: Handle,
					});
				});
			} catch (Error) {
				ToMountain(
					"sky-bridge",

					`[Sky:Notebooks] cel:notebook:kernel-source-actions handler failed: ${Error instanceof Error ? Error.message : String(Error)}`,
				);
			}
		};

		const OnVariables = (Event: Event): void => {
			try {
				const Detail = (Event as CustomEvent).detail as any;

				const Handle = Detail?.handle ?? Detail?.kernelHandle;

				const NotebookUri = Detail?.uri ?? Detail?.notebookUri;

				if (
					Handle === undefined ||
					Handle === null ||
					Handle === "" ||
					!NotebookUri
				) {
					return;
				}

				const RequestId =
					typeof Detail?.requestId === "string" &&
					Detail.requestId.length > 0
						? Detail.requestId
						: `sky-notebook-variables-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

				const ParentId = Detail?.parentId ?? null;

				const Kind =
					Detail?.kind === "indexed" ? "indexed" : "named";

				const Start =
					typeof Detail?.start === "number" ? Detail.start : 0;

				void InvokeMountain("sky:notebook:provideVariables", [
					Handle,
					RequestId,
					NotebookUri,
					ParentId,
					Kind,
					Start,
				]).then((Result) => {
					const Variables = Array.isArray(Result)
						? Result
						: Array.isArray(Result?.value)
							? Result.value
							: [];

					DispatchDom("cel:notebook:variables-result", {
						handle: Handle,

						notebookUri: NotebookUri,

						requestId: RequestId,

						variables: Variables,
					});
				});
			} catch (Error) {
				ToMountain(
					"sky-bridge",

					`[Sky:Notebooks] cel:notebook:variables handler failed: ${Error instanceof Error ? Error.message : String(Error)}`,
				);
			}
		};

		const OnPostRendererMessage = (Event: Event): void => {
			try {
				const Detail = (Event as CustomEvent).detail as any;

				const EditorId = Detail?.editorId ?? Detail?.editor ?? "";

				const RendererId =
					Detail?.rendererId ?? Detail?.renderer ?? "";

				const Message = Detail?.message ?? null;

				if (!EditorId && !RendererId) return;

				void InvokeMountain("sky:notebook:postRendererMessage", [
					EditorId,
					RendererId,
					Message,
				]);
			} catch (Error) {
				ToMountain(
					"sky-bridge",

					`[Sky:Notebooks] cel:notebook:post-renderer-message handler failed: ${Error instanceof Error ? Error.message : String(Error)}`,
				);
			}
		};

		const OnKernelMessage = (Event: Event): void => {
			try {
				const Detail = (Event as CustomEvent).detail as any;

				const Handle = Detail?.handle ?? Detail?.kernelHandle ?? "";

				const EditorId = Detail?.editorId ?? Detail?.editor ?? "";

				const Message = Detail?.message ?? null;

				if (Handle === "" || Handle === undefined || Handle === null) {
					return;
				}

				void NotifyCocoon(
					"ExtHostNotebookKernels$acceptKernelMessageFromRenderer",

					[Handle, EditorId, Message],
				);
			} catch (Error) {
				ToMountain(
					"sky-bridge",

					`[Sky:Notebooks] cel:notebook:kernel-message handler failed: ${Error instanceof Error ? Error.message : String(Error)}`,
				);
			}
		};

		document.addEventListener("cel:notebook:close", OnClose);

		document.addEventListener("cel:notebook:save", OnSave);

		document.addEventListener(
			"cel:notebook:kernel-source-actions",

			OnKernelSourceActions,
		);

		document.addEventListener("cel:notebook:variables", OnVariables);

		document.addEventListener(
			"cel:notebook:post-renderer-message",

			OnPostRendererMessage,
		);

		document.addEventListener(
			"cel:notebook:kernel-message",

			OnKernelMessage,
		);
	}

	// Re-bind opened notebooks when the workbench services appear late: the
	// `sky://notebook/opened` event can arrive before `__CEL_SERVICES__` is
	// populated, so the editor property listeners are attached here too.
	if (typeof window !== "undefined" && window.addEventListener) {
		window.addEventListener("cel:services-ready", () => {
			try {
				for (const Entry of OpenedNotebooks.values()) {
					const Context = ResolveNotebookContext(Entry.uri);

					DispatchDom("cel:notebook:bound", {
						editorIds: Context.editorIds,

						model: Context.model,

						uri: Entry.uri,

						viewType: Entry.viewType,
					});
				}
			} catch {
				/* swallow - binding is best-effort */
			}
		});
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

		if (
			Messaging &&
			typeof Messaging.onShouldPostMessage === "function"
		) {
			Messaging.onShouldPostMessage((Event: any): void => {
				try {
					const EditorId = Event?.editorId ?? Event?.editor ?? "";

					const RendererId =
						Event?.rendererId ?? Event?.renderer ?? "";

					if (!EditorId && !RendererId) return;

					void InvokeMountain("sky:notebook:postRendererMessage", [
						EditorId,
						RendererId,
						Event?.message ?? null,
					]);
				} catch (Error) {
					ToMountain(
						"sky-bridge",

						`[Sky:Notebooks] renderer onShouldPostMessage failed: ${Error instanceof Error ? Error.message : String(Error)}`,
					);
				}
			});
		}
	} catch {
		/* the renderer messaging service may not be populated yet */
	}

	// Wave 15: attach the workbench notebook model listeners so cell edits,
	// moves, language/mime/metadata changes reach the ext host (task-146).
	BindNotebookModels();
};

// ===== Wave 15: workbench notebook model edits forwarded to the ext host (task-146, append-only) =====
//
// ## Contract
//
// - `BindNotebookModels()` scans `INotebookService.getNotebookTextModels()`
//   and subscribes to `onDidAddNotebookDocument`/`onDidRemoveNotebookDocument`
//   at install and again on every `cel:services-ready`; each workbench
//   notebook text model gets one `onDidChangeContent` listener. The binding
//   state machine is `Opened` (listener attached, baseline `versionId`
//   recorded) -> `Edited` (a workbench content event was observed) ->
//   `ChangedNotified` (`ExtHostNotebookDocuments$acceptModelChanged` was sent
//   through `cocoon:notify`).
// - `MUST` convert the workbench `NotebookTextModel` raw events into the
//   compiled ext-host `NotebookCellsChangedEventDto` shapes and send
//   `ExtHostNotebookDocuments$acceptModelChanged` with `[uri, { value:
//   { rawEvents, versionId } }, dirty, metadata?]`:
//   kind 1 `ModelChange` becomes `{ kind, changes: [[index, deleteCount,
//   NotebookCellDto[]]] }` (cells mapped to `handle`, `uri`, `source` lines,
//   `eol`, `language`, `cellKind`, `outputs` (`{ outputId, metadata, items:
//   [{ mime, valueBytes }] }`), `metadata`, `internalMetadata`); kind 2
//   `Move` becomes `{ kind, index, length, newIdx }`; kind 5
//   `ChangeCellLanguage` becomes `{ kind, index, language }`; kind 7
//   `ChangeCellMetadata` becomes `{ kind, index, metadata }`; kind 10
//   `ChangeCellContent` becomes `{ kind, index }`; kind 12
//   `ChangeCellInternalMetadata` becomes `{ kind, index, internalMetadata }`;
//   kind 13 `ChangeCellMime` becomes `{ kind, index, mime }`; kind 11
//   `ChangeDocumentMetadata` is not a raw event but the trailing `metadata`
//   argument (`model.metadata`). Output bytes are base64-encoded
//   `valueBytes` strings that Cocoon's `Reverse` revives into `VSBuffer`.
// - `MUST NOT` forward kinds 6 (`Initialize`), 8 (`Output`), 9 (`OutputItem`)
//   or 100 (`Unknown`): outputs are owned by Mountain's
//   `sky://notebook/document-changed` projection and the kernel bridge's
//   `ApplyNotebookOutputEvents`, and echoing them back would duplicate the
//   ext-host change; `Initialize`/`Unknown` carry no ext-host change.
// - `MUST` preserve the no-lost-edits invariant: listeners attach at model
//   creation (`onDidAddNotebookDocument`) and via the install/services-ready
//   scan; a model bound at `versionId > 0` while the ext host already knows
//   the document (`sky://notebook/opened` observed) is resynchronized with
//   one full-cell `ModelChange` (`[[0, 1000000000, cells]]`, plus
//   `model.metadata`), and any conversion failure falls back to the same
//   full-state resync instead of dropping the event.
// - `MUST` send `dirty` from `NotebookModelResolver.isDirty(model.uri)`
//   (falling back to `true` when the resolver is absent) and mirror resolver
//   `onDidChangeDirty`/`onDidSaveNotebook` to
//   `ExtHostNotebookDocuments$acceptDirtyStateChanged(uri, dirty)` and
//   `$acceptModelSaved(uri)` for URIs the ext host knows.
// - Workbench content changes also relay as `cel:notebook:document-changed`
//   DOM events; dirty changes relay as `cel:notebook:dirty-changed`.
//
// ## Limits
//
// - Raw events of kinds 8/9 are not forwarded from the workbench model;
//   workbench-side output edits (for example a user clearing outputs) reach
//   the ext host only through Mountain's `updateExecution` projection.
// - The workbench `NotebookTextModel.versionId` is 0-based while Mountain's
//   stored document starts at version 1, so the ext-host document version may
//   not advance on the first forwarded edit; `versionId` is passed through
//   unchanged.
// - A workbench model created without an observed `sky://notebook/opened`
//   event is bound without a catch-up resync: edits before the listener
//   attached cannot be reconstructed and only later edits are forwarded.
// - The workbench model and Mountain's stored document can diverge for cell
//   edits (Mountain stores only its own cells and output projections); this
//   module only mirrors the workbench model to the ext host.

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
const BoundNotebookModels = new WeakMap<object, NotebookModelBinding>();

const NotebookModelBindings = new Map<string, NotebookModelBinding>();

/** One-shot service hooks (model add/remove, dirty/save, services-ready). */
let NotebookModelEventsHooked = false;

let NotebookModelResolverHooked = false;

let NotebookModelServicesReadyHooked = false;

let NotebookModelOpenedHooked = false;

/** JSON-safe URI components (`NormalizeUri` accepts this shape). */
const NotebookUriPayload = (Uri: unknown): unknown => {
	const Value = Uri as any;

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

	return UriText(Uri);
};

/**
 * Whether `sky://notebook/opened` announced the notebook for `Uri`. The opened
 * payload carries URI components (whose `UriText` is the path) while a
 * workbench model URI stringifies to the full `scheme:path`, so both forms are
 * matched by suffix, the same way `ResolveNotebookContext` pairs editors.
 */
const NotebookOpenedHas = (Uri: unknown): boolean => {
	const Target = UriText(Uri);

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

/** Base64-encodes bytes (`Buffer` when present, else `btoa`). */
const NotebookBytesBase64 = (Bytes: Uint8Array): string | undefined => {
	const NodeBuffer = (globalThis as any).Buffer;

	if (NodeBuffer?.from) {
		return NodeBuffer.from(
			Bytes.buffer,
			Bytes.byteOffset,
			Bytes.byteLength,
		).toString("base64");
	}

	const Btoa = (globalThis as any).btoa;

	if (typeof Btoa === "function") {
		let Binary = "";

		const Chunk = 0x2000;

		for (let Offset = 0; Offset < Bytes.length; Offset += Chunk) {
			const Part = Bytes.subarray(Offset, Offset + Chunk);

			for (let Index = 0; Index < Part.length; Index += 1) {
				Binary += String.fromCharCode(Part[Index]!);
			}
		}

		return Btoa(Binary);
	}

	return undefined;
};

/** Extracts bytes from a VSBuffer-like, view, array or base64/text value. */
const NotebookValueBytes = (Value: unknown): Uint8Array | undefined => {
	if (Value === null || Value === undefined) return undefined;

	if (typeof Value === "string") {
		const Encoder =
			typeof TextEncoder !== "undefined" ? new TextEncoder() : undefined;

		return Encoder ? Encoder.encode(Value) : undefined;
	}

	if (
		typeof ArrayBuffer !== "undefined" &&
		Value instanceof ArrayBuffer
	) {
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
			return Uint8Array.from(
				Value.map((Each) => Number(Each) & 0xff),
			);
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
				(Key) =>
					/^\d+$/.test(Key) &&
					typeof Record[Key] === "number",
			)
		) {
			const Length = Math.max(...Keys.map(Number)) + 1;

			const Bytes = new Uint8Array(Length);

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
	const Mime = typeof Item?.mime === "string" ? Item.mime : "";

	const Source =
		Item?.data ??
		Item?.valueBytes ??
		Item?.ValueBytes ??
		Item?.value ??
		Item?.Value;

	const Bytes = NotebookValueBytes(Source);

	const Encoded = Bytes ? NotebookBytesBase64(Bytes) : undefined;

	if (Encoded !== undefined) {
		return { mime: Mime, valueBytes: Encoded };
	}

	// Without a base64 codec, send the raw byte array: Cocoon's
	// `Wave7BytesOf` decodes numeric arrays as well.
	return Bytes
		? { mime: Mime, valueBytes: Array.from(Bytes) }
		: { mime: Mime };
};

/** Maps one workbench output (DTO or model) to the ext-host output DTO. */
const NotebookOutputDto = (Output: any): any => {
	const RawItems = Array.isArray(Output?.outputs)
		? Output.outputs
		: Array.isArray(Output?.items)
			? Output.items
			: [];

	return {
		items: RawItems.map(NotebookOutputItemDto),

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
			: Cell?.source ?? Cell?.value;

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

		internalMetadata: Cell?.internalMetadata ?? Cell?.executionSummary ?? {},

		language: Language,

		metadata: Cell?.metadata ?? {},

		outputs: Array.isArray(Cell?.outputs)
			? Cell.outputs.map(NotebookOutputDto)
			: [],

		source: NotebookCellSourceLines(Cell),

		uri: NotebookUriPayload(
			Cell?.uri ?? Cell?.document ?? Cell?.documentUri ?? "",
		),
	};
};

/** Maps every cell of a workbench model to the ext-host cell DTO list. */
const NotebookModelCellsDto = (Model: any): any[] => {
	const Cells = Array.isArray(Model?.cells) ? Model.cells : [];

	return Cells.map(NotebookCellDto);
};

/** Converts workbench raw events to the ext-host raw event shapes. */
const ConvertNotebookRawEvents = (
	RawEvents: any[],
): { metadata: any | undefined; metadataChanged: boolean; rawEvents: any[] } => {
	const Out: any[] = [];

	let Metadata: any = undefined;

	let MetadataChanged = false;

	for (const Event of RawEvents) {
		if (!Event || typeof Event !== "object") continue;

		const Kind = Event.kind;

		if (Kind === NotebookCellsChangeKind.ModelChange) {
			const Changes = Array.isArray(Event.changes) ? Event.changes : [];

			Out.push({
				changes: Changes.map((Change: any) => {
					const Index = Array.isArray(Change) ? Change[0] : 0;

					const DeleteCount = Array.isArray(Change) ? Change[1] : 0;

					const Cells =
						Array.isArray(Change) && Array.isArray(Change[2])
							? Change[2]
							: [];

					return [Index, DeleteCount, Cells.map(NotebookCellDto)];
				}),

				kind: Kind,
			});
		} else if (Kind === NotebookCellsChangeKind.Move) {
			Out.push({
				index: Event.index,

				kind: Kind,

				length: Event.length,

				newIdx: Event.newIdx,
			});
		} else if (Kind === NotebookCellsChangeKind.ChangeCellLanguage) {
			Out.push({ index: Event.index, kind: Kind, language: Event.language });
		} else if (Kind === NotebookCellsChangeKind.ChangeCellMetadata) {
			Out.push({
				index: Event.index,

				kind: Kind,

				metadata: Event.metadata ?? {},
			});
		} else if (Kind === NotebookCellsChangeKind.ChangeCellContent) {
			Out.push({ index: Event.index, kind: Kind });
		} else if (Kind === NotebookCellsChangeKind.ChangeCellInternalMetadata) {
			Out.push({
				index: Event.index,

				internalMetadata: Event.internalMetadata ?? {},

				kind: Kind,
			});
		} else if (Kind === NotebookCellsChangeKind.ChangeCellMime) {
			Out.push({ index: Event.index, kind: Kind, mime: Event.mime ?? null });
		} else if (Kind === NotebookCellsChangeKind.ChangeDocumentMetadata) {
			MetadataChanged = true;

			if (Event.metadata !== undefined) Metadata = Event.metadata;
		}
		// Kinds 6 (Initialize), 8/9 (Output/OutputItem) and 100 (Unknown) are
		// intentionally skipped: outputs are owned by Mountain's projection
		// and the kernel bridge, and Initialize/Unknown carry no ext-host
		// change.
	}

	return { metadata: Metadata, metadataChanged: MetadataChanged, rawEvents: Out };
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
	VersionId: number,
	MetadataChanged: boolean,
	Metadata?: any,
): void => {
	const Dirty = NotebookModelDirtyOf(Binding);

	const Args: any[] = [
		Binding.payload,

		{ value: { rawEvents: RawEvents, versionId: VersionId } },

		Dirty,
	];

	const NewMetadata = MetadataChanged
		? Metadata ?? Binding.model?.metadata ?? {}
		: undefined;

	if (MetadataChanged) Args.push(NewMetadata);

	void NotifyCocoon(
		"ExtHostNotebookDocuments$acceptModelChanged",
		Args,
	);

	Binding.lastVersionId = VersionId;

	Binding.phase = "ChangedNotified";

	DispatchDom("cel:notebook:document-changed", {
		dirty: Dirty,

		metadata: NewMetadata,

		rawEvents: RawEvents,

		uri: Binding.payload,

		versionId: VersionId,
	});
};

/**
 * Resynchronizes one bound model by replacing every ext-host cell with the
 * workbench model's current cells (used when edits predate the listener or a
 * conversion fails).
 */
const ResyncNotebookModel = (
	Binding: NotebookModelBinding,
	VersionId?: number,
): void => {
	const Version =
		typeof VersionId === "number"
			? VersionId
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
		const RawEvents = Array.isArray(Event?.rawEvents) ? Event.rawEvents : [];

		const VersionId =
			typeof Event?.versionId === "number"
				? Event.versionId
				: typeof Binding.model?.versionId === "number"
					? Binding.model.versionId
					: Binding.lastVersionId;

		// Defer the catch-up until the ext host knows the document; the resync
		// already includes the edit that triggered this event.
		if (Binding.needsCatchUp && NotebookOpenedHas(Binding.uri)) {
			Binding.needsCatchUp = false;

			ResyncNotebookModel(Binding, VersionId);

			return;
		}

		const Converted = ConvertNotebookRawEvents(RawEvents);

		if (
			Converted.rawEvents.length === 0 &&
			!Converted.metadataChanged
		) {
			Binding.lastVersionId = VersionId;

			return;
		}

		Binding.phase = "Edited";

		SendNotebookModelChanged(
			Binding,
			Converted.rawEvents,
			VersionId,
			Converted.metadataChanged,
			Converted.metadata,
		);
	} catch (Error) {
		ToMountain(
			"sky-bridge",

			`[Sky:Notebooks] workbench model change forward failed for ${Binding.key}: ${Error instanceof Error ? Error.message : String(Error)}`,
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

		const Uri = Model.uri;

		const Key = UriText(Uri);

		const Binding: NotebookModelBinding = {
			dispose: () => {},

			key: Key,

			lastVersionId:
				typeof Model.versionId === "number" ? Model.versionId : 0,

			model: Model,

			needsCatchUp:
				typeof Model.versionId === "number" && Model.versionId > 0,

			payload: NotebookUriPayload(Uri),

			phase: "Opened",

			uri: Uri,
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
		// already knows the document.
		if (Binding.needsCatchUp && Key && NotebookOpenedHas(Uri)) {
			Binding.needsCatchUp = false;

			ResyncNotebookModel(Binding, Binding.lastVersionId);
		}
	} catch (Error) {
		ToMountain(
			"sky-bridge",

			`[Sky:Notebooks] workbench model bind failed: ${Error instanceof Error ? Error.message : String(Error)}`,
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

		if (
			Binding.key &&
			NotebookModelBindings.get(Binding.key) === Binding
		) {
			NotebookModelBindings.delete(Binding.key);
		}
	} catch {
		/* best-effort detach */
	}
};

/**
 * Mirrors workbench dirty/save state from `INotebookEditorModelResolverService`
 * for URIs the ext host already knows.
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
					const Uri =
						Model?.resource ?? Model?.notebook?.uri ?? Model?.uri;

					const Key = UriText(Uri);

					if (
						!Key ||
						(!NotebookOpenedHas(Uri) &&
							!NotebookModelBindings.has(Key))
					) {
						return;
					}

					const Dirty =
						typeof Model?.isDirty === "function"
							? Boolean(Model.isDirty())
							: typeof Resolver.isDirty === "function"
								? Boolean(Resolver.isDirty(Uri))
								: true;

					void NotifyCocoon(
						"ExtHostNotebookDocuments$acceptDirtyStateChanged",

						[NotebookUriPayload(Uri), Dirty],
					);

					DispatchDom("cel:notebook:dirty-changed", {
						dirty: Dirty,

						uri: NotebookUriPayload(Uri),
					});
				} catch {
					/* best-effort dirty mirror */
				}
			});
		}

		if (typeof Resolver.onDidSaveNotebook === "function") {
			Resolver.onDidSaveNotebook((Resource: any): void => {
				try {
					const Key = UriText(Resource);

					if (
						!Key ||
						(!NotebookOpenedHas(Resource) &&
							!NotebookModelBindings.has(Key))
					) {
						return;
					}

					void NotifyCocoon(
						"ExtHostNotebookDocuments$acceptModelSaved",

						[NotebookUriPayload(Resource)],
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
 * services-ready rebinding (idempotent).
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

						const Target = UriText(Detail?.uri ?? Detail);

						for (const Binding of NotebookModelBindings.values()) {
							if (!Binding.needsCatchUp) continue;

							const Bound = UriText(Binding.uri);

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

		if (
			!NotebookModelServicesReadyHooked &&
			typeof window !== "undefined" &&
			window.addEventListener
		) {
			NotebookModelServicesReadyHooked = true;

			window.addEventListener("cel:services-ready", () => {
				try {
					BindNotebookModels();
				} catch {
					/* best-effort rebind */
				}
			});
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
	} catch (Error) {
		ToMountain(
			"sky-bridge",

			`[Sky:Notebooks] workbench model scan failed: ${Error instanceof Error ? Error.message : String(Error)}`,
		);
	}
};

// ===== End Wave 15: workbench notebook model edits forwarded to the ext host (task-146, append-only) =====
