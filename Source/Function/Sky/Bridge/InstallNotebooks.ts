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
 * - Implementation lives under `InstallNotebooks/`: the installer entry, state
 *   initializer, channel registration, lifecycle and fallback handlers,
 *   bridge helpers, URI and editor resolution, raw-event conversion and
 *   model binding in `Function/`, the dependency, binding and state types in
 *   `Type/`, and module state and change-kind constants in `Value/`.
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

export { default } from "./InstallNotebooks/Function/InstallNotebooks.js";

export { default as ResetNotebooksSession } from "./InstallNotebooks/Function/ResetNotebooksSession.js";
