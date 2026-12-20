/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations.ts: bridges editor decorations, edits, reveals and editor-state events to Mountain IPC.
 *
 * @module Bridge/InstallEditorOperations
 *
 * ## Contract
 *
 * - Registers `SkyEvent.DecorationSetRanges` (routes each batch entry to matching editors via `setDecorationsByType("ext", key, rangesOrOptions)`, falling back to `setDecorations`), `SkyEvent.EditorApplyTextEdits` (applies `{ uri, edits }` through `executeEdits("extension-host", Ops)`), and `SkyEvent.EditorRevealRange` (calls `revealRange(MonacoRange, RevealType)`).
 * - Editor lookup MUST use full URI equality; unmatched URIs are reported through `ToMountain`.
 * - Subscribes `CodeEditorService.onDidChangeActiveCodeEditor` to send `sky:editor:activeChanged`, re-subscribes the active editor's cursor selection (`sky:editor:selectionChanged`), scroll (`sky:editor:visibleRangesChanged`, debounced 60 ms) and options (`sky:editor:optionsChanged`) events, disposing the previous selection listener on each switch.
 * - Wires `onDidChangeModelContent` on existing and added editors, debounced 300 ms per URI and deduped by model version id; accumulates per-event change batches (or uses `getContentChanges()` when present) and sends incremental `{ uri, version, changes | batches }` on `sky:model:contentChanged`, falling back to `{ content, uri, version }` on first flush, empty/oversized delta or invoke failure; `onCodeEditorRemove` clears pending timers, version bookkeeping and listeners.
 * - Subscribes `TextFile.files.onDidSave`/`TextFile.onDidSave` to send `textFile:save`, `Editor.onDidActiveEditorChange` to hook diff `onDidUpdateDiff` and send `sky:editor:diffInformationChanged`, `Editor.onDidVisibleEditorsChange` to send `sky:editor:visibleChanged` (deduped), and `EditorGroups` group/tab events to send `sky:editor:tabsChanged` (coalesced 16 ms and deduped) and `sky:editor:viewColumnChanged` on moves.
 *
 * ## Limits
 *
 * - All workbench event wiring is wrapped in `try`/`catch`; if a service is absent at install time it is not retried.
 * - Listener errors are swallowed; IPC failures are ignored via `.catch(() => {})`.
 * - Range conversion accepts both VS Code 0-based (`_start._line`/`_start._character`) and Monaco 1-based (`startLineNumber`/`startColumn`) shapes; missing values default to line/column `1`.
 * - `sky:editor:optionsChanged` reads `tabSize` via `getOptions().get(undefined)`, so the tab size is only reported if that call returns a number.
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { ToMountain } from "./Diagnostic.js";

/** Installs the editor operations handlers and workbench event subscriptions. */
export default async (Dependencies: {
	Register: (
		Channel: string,

		Handler: (Payload: any) => void,
	) => Promise<void>;

	GetServices: () => {
		CodeEditorService?: {
			listCodeEditors?(): unknown[];

			onDidChangeActiveCodeEditor?(
				handler: (editor: unknown) => void,
			): void;
		};

		[key: string]: unknown;
	} | null;

	Invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
}): Promise<void> => {

	const { Register, GetServices, Invoke } = Dependencies;

	// ---- setDecorations (apply ranges to a decoration type) ----
	// Mountain emits this when an extension calls
	// `editor.setDecorations(type, ranges)`. We route each entry to
	// ICodeEditorService → find editor by URI →
	// `editor.setDecorationsByType("ext", key, ranges)`. The payload is
	// `{ batch: [{ decorationTypeKey, uri, rangesOrOptions }] }`.
	await Register(SkyEvent.DecorationSetRanges, (Payload: any) => {
		const Services = GetServices();

		const CodeEditorService = (Services as any)?.CodeEditorService;

		const Entries: any[] = Array.isArray(Payload?.batch)

			? Payload.batch
			: [Payload];

		for (const Entry of Entries) {
			try {
				const Key = Entry?.decorationTypeKey;

				const Uri = Entry?.uri;

				const RangesOrOptions = Entry?.rangesOrOptions ?? [];

				if (!Key || !Uri) continue;

				const Editors: any[] =
					CodeEditorService?.listCodeEditors?.() ?? [];

				let Matched = false;

				for (const Ed of Editors) {
					try {
						const EditorURI = Ed?.getModel?.()?.uri?.toString?.();

						// Full-URI equality only - suffix matching bled
						// decorations into unrelated editors that merely
						// share a basename (e.g. every `index.ts`).
						if (EditorURI !== Uri) {
							continue;
						}

						Matched = true;

						// Monaco's CodeEditor exposes `setDecorationsByType
						// (description, decorationTypeKey, decorations)` -
						// the form that resolves styling against the
						// type registered through `registerDecorationType`.
						// The earlier `editor.setDecorations(key, ranges)`
						// call hit a different API (the deprecated
						// `editor.setDecorations` no longer exists on
						// current Monaco), so decorations silently dropped.
						// "ext" matches the description we registered in
						// `InstallTasksAndDecorations.ts`.
						if (typeof Ed.setDecorationsByType === "function") {
							Ed.setDecorationsByType(
								"ext",

								Key,

								RangesOrOptions,
							);
						} else if (typeof Ed.setDecorations === "function") {
							// Older Monaco fallback - kept for graceful
							// degradation, but the registered-type path
							// above is what production paint relies on.
							Ed.setDecorations(Key, RangesOrOptions);
						}
					} catch {
						/* skip bad editor */
					}
				}

				if (!Matched) {
					ToMountain(
						"sky-bridge",

						`[SkyBridge] decoration/set-ranges: no editor matches ${Uri}`,
					);
				}
			} catch {
				/* skip bad entry */
			}
		}
	});

	// ---- editor.edit() text mutations ----
	// Mountain emits this when an extension calls `editor.edit(cb)`.
	// Payload: `{ uri, edits: [{range, text}] }`.
	await Register(SkyEvent.EditorApplyTextEdits, (Payload: any) => {
		const Services = GetServices();

		const CodeEditorService = (Services as any)?.CodeEditorService;

		const Uri = Payload?.uri;

		const Edits: any[] = Array.isArray(Payload?.edits) ? Payload.edits : [];

		if (!Uri || !Edits.length) return;

		const Editors: any[] = CodeEditorService?.listCodeEditors?.() ?? [];

		let Matched = false;

		for (const Ed of Editors) {
			try {
				const EditorURI = Ed?.getModel?.()?.uri?.toString?.();

				// Full-URI equality only - suffix matching applied edits
				// to unrelated editors that merely share a basename.
				if (EditorURI !== Uri) continue;

				Matched = true;

				// Convert to Monaco edit operations and apply.
				// Handles both VS Code 0-based Range (_start._line) and
				// already-1-based Monaco ranges (startLineNumber).
				const ExtL = (Value: any, Fb: number): number =>
					typeof Value?._line === "number"
						? Value._line + 1
						: typeof Value?.line === "number"
							? Value.line + 1
							: Fb;

				const ExtC = (Value: any, Fb: number): number =>
					typeof Value?._character === "number"
						? Value._character + 1
						: typeof Value?.character === "number"
							? Value.character + 1
							: Fb;

				const Ops = Edits.map((E: any) => {
					const R = E.range ?? E._range ?? {};

					const S = R._start ?? R.start ?? {};

					const En = R._end ?? R.end ?? {};

					return {
						forceMoveMarkers: true,
						range: {
							endColumn: R.endColumn ?? ExtC(En, 1),
							endLineNumber: R.endLineNumber ?? ExtL(En, 1),
							startColumn: R.startColumn ?? ExtC(S, 1),
							startLineNumber: R.startLineNumber ?? ExtL(S, 1),
						},
						text: E.text ?? E._newText ?? E.newText ?? "",
					};
				});

				Ed.executeEdits?.("extension-host", Ops);

				break;
			} catch {
				/* skip */
			}
		}

		if (!Matched) {
			ToMountain(
				"sky-bridge",

				`[SkyBridge] editor/apply-text-edits: no editor matches ${Uri}`,
			);
		}
	});

	// ---- Sky → Mountain: push active editor and selection state ----
	// Wire into the workbench's ICodeEditorService events so Mountain
	// (and through it, Cocoon) always knows the current editor and
	// selection.
	try {
		const Services = GetServices();

		const CodeEditorService = (Services as any)?.CodeEditorService;

		// Resolve the view column (1-based) for the active editor group.
		// `EditorGroups.activeGroup.index` is 0-based, so we add 1.
		// Falls back to 1 when the service isn't yet available.
		/** Resolves the active group's 1-based view column, defaulting to `1`. */
		const GetViewColumn = (): number => {
			try {
				const Groups = (Services as any)?.EditorGroups;

				const Index = Groups?.activeGroup?.index;

				return typeof Index === "number" ? Index + 1 : 1;
			} catch {
				return 1;
			}
		};

		// Single onDidChangeActiveCodeEditor subscription handles both
		// sky:editor:activeChanged AND selection-change wiring. Two separate
		// subscriptions caused the service event to fire twice on every editor
		// switch - once per listener - doubling all downstream IPC calls.
		if (CodeEditorService?.onDidChangeActiveCodeEditor) {
			let SelectionDisposable: (() => void) | null = null;

			// Shared across editor switches so the teardown below can
			// clear a flush still pending from the previous editor.
			let ScrollFlushTimer: ReturnType<typeof setTimeout> | null = null;

			CodeEditorService.onDidChangeActiveCodeEditor((Ed: any) => {
				// Fire active-editor IPC (was the first standalone subscription).
				try {
					const Uri = Ed?.getModel?.()?.uri?.toString?.();

					if (Uri) {
						const Sels = Ed?.getSelections?.() ?? [];

						Invoke("MountainIPCInvoke", {
							method: "sky:editor:activeChanged",
							params: [
								{
									selections: Sels,
									uri: Uri,
									viewColumn: GetViewColumn(),
								},
							],
						}).catch(() => {});
					}
				} catch {}

				// Dispose the previous editor's selection listener to prevent
				// unbounded accumulation (one permanent listener per switch).
				try {
					SelectionDisposable?.();
				} catch {}

				SelectionDisposable = null;

				if (ScrollFlushTimer !== null) {
					clearTimeout(ScrollFlushTimer);

					ScrollFlushTimer = null;
				}

				if (!Ed) return;

				const D = Ed.onDidChangeCursorSelection?.((E: any) => {
					try {
						const Uri = Ed.getModel?.()?.uri?.toString?.();

						if (!Uri) return;

						const Sels = E?.selection
							? [E.selection, ...(E.secondarySelections ?? [])]
							: [];

						Invoke("MountainIPCInvoke", {
							method: "sky:editor:selectionChanged",
							params: [
								{
									selections: Sels,
									uri: Uri,
									viewColumn: GetViewColumn(),
								},
							],
						}).catch(() => {});
					} catch {}
				});

				// Scroll / visible-ranges change. Monaco's
				// `onDidScrollChange` fires per frame while the user
				// scrolls; debounce to 60ms so we ship at most ~16fps
				// of IPC. Payload mirrors VS Code's
				// `TextEditorVisibleRangesChangeEvent` shape - a
				// single `visibleRanges` array. Subscribers (code lens
				// providers, "Open Reference in Peek View", `vscode.git`'s
				// minimap) consume this to lazy-load decorations.
				Ed.onDidScrollChange?.(() => {
					if (ScrollFlushTimer !== null) return;

					ScrollFlushTimer = setTimeout(() => {
						ScrollFlushTimer = null;

						try {
							const Uri = Ed.getModel?.()?.uri?.toString?.();

							if (!Uri) return;

							const VisibleRanges =
								typeof Ed.getVisibleRanges === "function"
									? Ed.getVisibleRanges()

									: [];

							Invoke("MountainIPCInvoke", {
								method: "sky:editor:visibleRangesChanged",
								params: [
									{
										uri: Uri,
										viewColumn: GetViewColumn(),
										visibleRanges: VisibleRanges,
									},
								],
							}).catch(() => {});
						} catch {
							/* swallow */
						}
					}, 60);
				});

				// Editor option changes (tab size, word wrap, etc.).
				// VS Code exposes `TextEditorOptions`; the workbench's
				// option-mutation surfaces fire `onDidChangeConfiguration`
				// on Monaco. Forward the resolved options so the
				// `vscode.window.onDidChangeTextEditorOptions` event
				// fires for extensions reading active editor options.
				Ed.onDidChangeConfiguration?.((E: any) => {
					try {
						const Uri = Ed.getModel?.()?.uri?.toString?.();

						if (!Uri) return;

						const ResolvedOptions = Ed.getOptions?.();

						const TabSize = ResolvedOptions?.get?.(
							/* EditorOption.tabSize */ undefined,
						);

						const InsertSpaces =
							Ed.getModel?.()?.getOptions?.()?.insertSpaces;

						Invoke("MountainIPCInvoke", {
							method: "sky:editor:optionsChanged",
							params: [
								{
									options: {
										changedConfiguration: E,
										insertSpaces:
											typeof InsertSpaces === "boolean"
												? InsertSpaces
												: undefined,
										tabSize:
											typeof TabSize === "number"
												? TabSize
												: undefined,
									},
									uri: Uri,
									viewColumn: GetViewColumn(),
								},
							],
						}).catch(() => {});
					} catch {
						/* swallow */
					}
				});

				// IDisposable from Monaco is either { dispose() } or a function.
				if (D && typeof D.dispose === "function") {
					SelectionDisposable = () => D.dispose();
				} else if (typeof D === "function") {
					SelectionDisposable = D;
				}
			});
		}

		// Wire Monaco model content changes → Mountain → Cocoon `onDidChangeTextDocument`.
		// Debounce at 300ms per model so fast typists don't flood Mountain with IPC.
		// This is the critical path for LSP (diagnostics, completions, etc.) to see
		// up-to-date content.
		//
		// Sending the whole document on every flush made each keystroke burst
		// O(document) over IPC. Accumulate the per-event `e.changes` batches and
		// ship them incrementally instead; full text is only sent when a delta
		// cannot be trusted (first flush, empty/oversized delta, invoke error).
		if (CodeEditorService) {
			const PendingChanges = new Map<
				string,

				ReturnType<typeof setTimeout>
			>();

			// Last version id shipped per URI - undo coalescing and no-op
			// edits leave the version unchanged, so the resend can be skipped.
			const LastFlushedVersion = new Map<string, number>();

			// Ordered batches accumulated during the debounce window. Each
			// batch keeps its own model version because Monaco's change ranges
			// are relative to the document state after the previous batch.
			const PendingBatches = new Map<
				string,

				Array<{ changes: any[]; version: number }>
			>();

			// URIs whose pending window must fall back to full text because an
			// event carried no usable change list.
			const ForceFull = new Set<string>();

			// Content-listener disposables keyed per editor, mirroring how
			// `SelectionDisposable` above is stored and disposed - torn
			// down in `onCodeEditorRemove` so stale closures stop firing.
			const ContentDisposables = new Map<unknown, () => void>();

			// Largest delta worth shipping; beyond these limits a full-text
			// replace is cheaper and avoids huge JSON change payloads.
			const MaxDeltaBytes = 262_144;

			const MaxDeltaChanges = 2_048;

			/** Normalises one Monaco change into the 1-based wire shape. */
			const NormalizeChange = (Change: any): any => {
				const Range = Change?.range ?? {};

				return {
					range: {
						endColumn: Range.endColumn ?? 1,

						endLineNumber: Range.endLineNumber ?? 1,

						startColumn: Range.startColumn ?? 1,

						startLineNumber: Range.startLineNumber ?? 1,
					},

					rangeLength:
						typeof Change?.rangeLength === "number"
							? Change.rangeLength
							: 0,

					rangeOffset:
						typeof Change?.rangeOffset === "number"
							? Change.rangeOffset
							: 0,

					text: typeof Change?.text === "string" ? Change.text : "",
				};
			};

			/** Normalises a list of Monaco changes, dropping non-objects. */
			const NormalizeChanges = (Changes: any): any[] =>
				Array.isArray(Changes)

					? Changes.filter(
							(Change) => Change && typeof Change === "object",
						).map(NormalizeChange)

					: [];

			/**
			 * Reads `model.getContentChanges()` when the runtime provides it.
			 * Newer Monaco builds expose the accumulated event list there;
			 * the vendored tree does not, so the accumulator below is primary
			 * and this is a best-effort upgrade.
			 */
			const ReadModelContentChanges = (
				Model: any,

				FallbackVersion: number,

				AfterVersion: number | undefined,
			): Array<{ changes: any[]; version: number }> | null => {
				if (typeof Model?.getContentChanges !== "function") return null;

				try {
					const Raw = Model.getContentChanges();

					if (!Array.isArray(Raw) || !Raw.length) return null;

					// Shape A: array of event objects `{ changes, versionId }`.
					if (
						Raw[0] &&
						typeof Raw[0] === "object" &&
						Array.isArray(Raw[0].changes)
					) {
						const Batches = Raw.map((Entry: any) => ({
							changes: NormalizeChanges(Entry?.changes),
							version:
								typeof Entry?.versionId === "number"
									? Entry.versionId
									: typeof Entry?.version === "number"
										? Entry.version
										: FallbackVersion,
						})).filter(
							(Batch: { changes: any[]; version: number }) =>
								Batch.changes.length > 0 &&
								(AfterVersion === undefined ||
									Batch.version > AfterVersion),
						);

						return Batches.length ? Batches : null;
					}

					// Shape B: a flat array of changes.
					const Flat = NormalizeChanges(Raw);

					if (!Flat.length) return null;

					if (
						AfterVersion !== undefined &&
						FallbackVersion <= AfterVersion
					)

						return null;

					return [{ changes: Flat, version: FallbackVersion }];
				} catch {
					return null;
				}
			};

			/** Sends the full model text as the fallback payload. */
			const SendFullContent = (Ed: any, Uri: string, Version: number) => {
				try {
					const Content = Ed?.getModel?.()?.getValue?.() ?? "";

					Invoke("MountainIPCInvoke", {
						method: "sky:model:contentChanged",
						params: [
							{ content: Content, uri: Uri, version: Version },
						],
					}).catch(() => {});
				} catch {
					/* swallow */
				}
			};

			/** Sends the model content for `Ed` if its version changed since the last flush. */
			const FlushChanges = (Ed: any) => {
				const Model = Ed?.getModel?.();

				const Uri = Model?.uri?.toString?.();

				if (!Uri) return;

				const Version = Model?.getVersionId?.() ?? 1;

				if (LastFlushedVersion.get(Uri) === Version) {
					PendingBatches.delete(Uri);

					ForceFull.delete(Uri);

					return;
				}

				const PreviousVersion = LastFlushedVersion.get(Uri);

				const Forced = ForceFull.has(Uri);

				ForceFull.delete(Uri);

				let Batches = PendingBatches.get(Uri) ?? [];

				PendingBatches.delete(Uri);

				// Prefer the runtime's accumulated changes when available; they
				// may be coalesced more tightly than our per-event accumulator.
				const RuntimeBatches = Forced
					? null
					: ReadModelContentChanges(Model, Version, PreviousVersion);

				if (RuntimeBatches) Batches = RuntimeBatches;

				// Dedupe by version and drop empty batches; an empty list means
				// there is no safe delta to apply.
				const Seen = new Set<number>();

				Batches = Batches.filter((Batch) => {
					if (
						!Batch ||
						!Array.isArray(Batch.changes) ||
						!Batch.changes.length
					)

						return false;

					if (Seen.has(Batch.version)) return false;

					Seen.add(Batch.version);

					return true;
				});

				const ChangeCount = Batches.reduce(
					(Total, Batch) => Total + Batch.changes.length,

					0,
				);

				const DeltaBytes = Batches.reduce(
					(Total, Batch) =>
						Total +
						Batch.changes.reduce(
							(Sum, Change) =>
								Sum +
								(typeof Change?.text === "string"
									? Change.text.length
									: 0),

							0,
						),

					0,
				);

				// First flush has no trusted baseline in Mountain; empty or
				// oversized deltas fall back to full text.
				const UseDelta =
					PreviousVersion !== undefined &&
					!Forced &&
					Batches.length > 0 &&
					ChangeCount <= MaxDeltaChanges &&
					DeltaBytes <= MaxDeltaBytes;

				LastFlushedVersion.set(Uri, Version);

				if (!UseDelta) {
					SendFullContent(Ed, Uri, Version);

					return;
				}

				const Payload: any =
					Batches.length === 1
						? {
								changes: Batches[0]!.changes,

								uri: Uri,

								version: Version,
							}

						: {
								batches: Batches.map((Batch) => ({
									changes: Batch.changes,
									version: Batch.version,
								})),

								uri: Uri,

								version: Version,
							};

				// A failed delta must not silently drop the edit: resend the
				// full text for the same version.
				Invoke("MountainIPCInvoke", {
					method: "sky:model:contentChanged",
					params: [Payload],
				}).catch(() => {
					SendFullContent(Ed, Uri, Version);
				});
			};

			/** Wires a debounced content listener onto `Ed` once and stores its disposable. */
			const SetupEditorListener = (Ed: any) => {
				if (!Ed || (Ed as any).__celContentListened) return;

				(Ed as any).__celContentListened = true;

				const D = Ed.onDidChangeModelContent?.((E: any) => {
					const Model = Ed?.getModel?.();

					const Uri = Model?.uri?.toString?.() ?? "";

					if (!Uri) return;

					const Version =
						typeof E?.versionId === "number"
							? E.versionId
							: (Model?.getVersionId?.() ?? 1);

					// Dedupe by version: repeated events for the same model
					// version carry nothing new.
					const Flushed = LastFlushedVersion.get(Uri);

					if (Flushed !== undefined && Version <= Flushed) return;

					const Changes = NormalizeChanges(E?.changes);

					if (!Changes.length) {
						// No delta available: this window must send full text.
						PendingBatches.delete(Uri);

						ForceFull.add(Uri);
					} else if (!ForceFull.has(Uri)) {
						const Queued = PendingBatches.get(Uri) ?? [];

						const Last = Queued.length
							? Queued[Queued.length - 1]!.version
							: undefined;

						if (Last !== undefined && Version <= Last) return;

						Queued.push({ changes: Changes, version: Version });

						PendingBatches.set(Uri, Queued);
					}

					if (PendingChanges.has(Uri))

						clearTimeout(PendingChanges.get(Uri)!);

					PendingChanges.set(
						Uri,

						setTimeout(() => {
							PendingChanges.delete(Uri);

							FlushChanges(Ed);
						}, 300),
					);
				});

				// IDisposable from Monaco is either { dispose() } or a function.
				if (D && typeof D.dispose === "function") {
					ContentDisposables.set(Ed, () => D.dispose());
				} else if (typeof D === "function") {
					ContentDisposables.set(Ed, D);
				}
			};

			// Wire into all currently-open editors
			const ExistingEditors: any[] =
				CodeEditorService.listCodeEditors?.() ?? [];

			for (const Ed of ExistingEditors) {
				try {
					SetupEditorListener(Ed);
				} catch {}
			}

			// Wire into future editors
			CodeEditorService.onCodeEditorAdd?.((Ed: any) => {
				try {
					SetupEditorListener(Ed);
				} catch {}
			});

			// Dispose the content listener and drop the per-URI bookkeeping
			// when an editor goes away; clearing the flag lets a re-added
			// editor be re-wired.
			CodeEditorService.onCodeEditorRemove?.((Ed: any) => {
				try {
					const Uri = Ed?.getModel?.()?.uri?.toString?.() ?? "";

					if (Uri) {
						const Pending = PendingChanges.get(Uri);

						if (Pending !== undefined) clearTimeout(Pending);

						PendingChanges.delete(Uri);

						PendingBatches.delete(Uri);

						ForceFull.delete(Uri);

						LastFlushedVersion.delete(Uri);
					}

					ContentDisposables.get(Ed)?.();

					ContentDisposables.delete(Ed);

					(Ed as any).__celContentListened = false;
				} catch {}
			});
		}
	} catch {
		/* workbench events not yet available */
	}

	// ---- onDidSaveTextDocument (workbench in-editor saves) ----
	// `ITextFileService` (exposed as `__CEL_SERVICES__.TextFile`) fires
	// `files.onDidSave` when the workbench saves a model (Cmd+S, save-all,
	// auto-save). The buffered save path (file:open / fd write / file:close)
	// never reaches Mountain's `$acceptModelSaved` notification - only the
	// unbuffered `file:writeFile` path fires it - so forward the save via
	// the existing `textFile:save` wire method (stat-only save hint;
	// `Model/TextfileSave.rs`).
	try {
		const Services = GetServices();

		const TextFile = (Services as any)?.TextFile;

		const OnDidSave = TextFile?.files?.onDidSave ?? TextFile?.onDidSave;

		if (typeof OnDidSave === "function") {
			OnDidSave((E: any) => {
				try {
					const Resource = E?.model?.resource ?? E?.resource;

					const Uri = Resource?.toString?.() ?? null;

					if (!Uri) return;

					const VersionID =
						E?.model?.textEditorModel?.getVersionId?.() ??
						undefined;

					Invoke("MountainIPCInvoke", {
						method: "textFile:save",
						params: [
							{
								external: Uri,
								fsPath: Resource?.fsPath,
								path: Resource?.path,
								versionId: VersionID,
							},
						],
					}).catch(() => {});
				} catch {
					/* swallow */
				}
			});
		}
	} catch {
		/* ITextFileService not yet exposed */
	}

	// ---- onDidChangeTextEditorDiffInformation ----
	// When the active editor pane is a diff editor (file vs git index,
	// vs disk, vs HEAD, ...), Monaco's diff widget exposes `onDidUpdateDiff`
	// which fires once the diff computation settles. Stock VS Code
	// re-emits this as `vscode.window.onDidChangeTextEditorDiffInformation`
	// so extensions surfacing diff-relative annotations (GitLens, Pull
	// Requests, Git Graph) can refresh their inline counters.
	//
	// We subscribe at active-editor changes: each time the user opens a
	// diff (or moves between diffs), check whether the active pane's
	// control quacks like a diff editor and hook `onDidUpdateDiff`. The
	// per-diff disposable is dropped on the next active-editor change.
	try {
		const Services = GetServices();

		const EditorService = (Services as any)?.Editor;

		if (EditorService?.onDidActiveEditorChange) {
			let DiffDisposable: (() => void) | null = null;

			/** Re-hooks the active diff editor control, tearing down the previous subscription first. */
			const HookDiff = () => {
				// Tear down any previous diff subscription so we never
				// accumulate listeners across editor switches.
				try {
					DiffDisposable?.();
				} catch {
					/* swallow */
				}

				DiffDisposable = null;

				try {
					const Pane = EditorService.activeEditorPane;

					const Control = Pane?.getControl?.();

					// Diff widgets expose both `getOriginalEditor()` and
					// `getModifiedEditor()` plus `onDidUpdateDiff`.
					if (
						!Control ||
						typeof Control.onDidUpdateDiff !== "function" ||
						typeof Control.getModifiedEditor !== "function"
					) {
						return;
					}

					const Modified = Control.getModifiedEditor();

					const ModifiedURI =
						Modified?.getModel?.()?.uri?.toString?.() ?? null;

					const Original = Control.getOriginalEditor?.();

					const OriginalURI =
						Original?.getModel?.()?.uri?.toString?.() ?? null;

					/** Sends the current line changes and diff URIs to Mountain. */
					const Emit = () => {
						try {
							// `getLineChanges()` returns the diff hunk
							// array (or null while a computation is in
							// flight). The shape mirrors VS Code's
							// `LineChange[]`: `{
							//   originalStartLineNumber,
							//   originalEndLineNumber,
							//   modifiedStartLineNumber,
							//   modifiedEndLineNumber,
							//   charChanges?
							// }`.
							const Changes =
								typeof Control.getLineChanges === "function"
									? (Control.getLineChanges() ?? [])

									: [];

							Invoke("MountainIPCInvoke", {
								method: "sky:editor:diffInformationChanged",
								params: [
									{
										changes: Changes,
										modifiedUri: ModifiedURI,
										originalUri: OriginalURI,
									},
								],
							}).catch(() => {});
						} catch {
							/* swallow */
						}
					};

					// Emit once at hook-time (initial diff is settled by
					// the time `onDidActiveEditorChange` fires for a diff
					// pane), then again on every recomputation.
					Emit();

					const D = Control.onDidUpdateDiff(Emit);

					if (D && typeof D.dispose === "function") {
						DiffDisposable = () => D.dispose();
					} else if (typeof D === "function") {
						DiffDisposable = D;
					}
				} catch {
					/* swallow - diff editor may have torn down mid-hook */
				}
			};

			EditorService.onDidActiveEditorChange(HookDiff);

			// And hook the current active pane on first wire-up so a diff
			// that was already open at boot fires immediately.
			HookDiff();
		}
	} catch {
		/* IEditorService not yet exposed */
	}

	// ---- onDidChangeVisibleTextEditors ----
	// Subscribe to IEditorService.onDidVisibleEditorsChange and forward
	// every change as a single Mountain IPC call. Mountain then fans out
	// to Cocoon as `$acceptVisibleEditorsChanged` so extensions hooking
	// `vscode.window.onDidChangeVisibleTextEditors` (linters, lazy code
	// lens, diagnostic clearers) react when the user opens / closes /
	// switches tabs. Without this, those subscribers never fire and
	// stale diagnostics accumulate against closed files.
	try {
		const Services = GetServices();

		const EditorService = (Services as any)?.Editor;

		if (EditorService?.onDidVisibleEditorsChange) {
			// Dedupe consecutive identical snapshots - the workbench fires
			// `onDidVisibleEditorsChange` from multiple internal sources for
			// a single user action (active editor change, group focus change,
			// tab reorder). Sending the same URI array repeatedly produces
			// duplicated `$acceptVisibleEditorsChanged` callbacks in Cocoon
			// for every interaction, which inflates IPC traffic and (with
			// the `applyDecorations` re-run cost) shows up as input lag.
			let LastVisibleSerialized = "";

			EditorService.onDidVisibleEditorsChange(() => {
				try {
					const Visible: any[] =
						EditorService.visibleTextEditorControls ??
						EditorService.visibleEditorPanes ??
						[];

					const Uris: string[] = [];

					for (const Pane of Visible) {
						try {
							const Uri =
								Pane?.getModel?.()?.uri?.toString?.() ??
								Pane?.input?.resource?.toString?.() ??
								Pane?.input?.editorInput?.resource?.toString?.();

							if (Uri) Uris.push(Uri);
						} catch {
							/* one pane failed, keep iterating */
						}
					}

					const Serialized = Uris.join("\n");

					if (Serialized === LastVisibleSerialized) return;

					LastVisibleSerialized = Serialized;

					Invoke("MountainIPCInvoke", {
						method: "sky:editor:visibleChanged",
						params: [{ uris: Uris }],
					}).catch(() => {});
				} catch {
					/* swallow - workbench may be tearing down */
				}
			});
		}
	} catch {
		/* IEditorService not yet exposed */
	}

	// ---- onDidChangeTabs / onDidChangeTabGroups ----
	// Tab-level events are produced by IEditorGroupsService when the user
	// opens, closes, moves, or pins a tab. The workbench fires
	// `onDidChangeActiveGroup` and `onDidAddGroup` / `onDidRemoveGroup` at
	// group granularity; tab-level changes per group come through each
	// group's own `onDidModelChange` event (the group model holds the
	// ordered editor list = tabs).
	try {
		const Services = GetServices();

		const EditorGroups = (Services as any)?.EditorGroups;

		if (EditorGroups?.onDidChangeActiveGroup) {
			// `FlushTabs` is bound to three group-level events plus every
			// per-group `onDidModelChange`. A single tab-click fires three to
			// four of these in close succession; without a snapshot dedupe
			// every click sends three identical `sky:editor:tabsChanged`
			// payloads to Mountain, which re-fans to Cocoon and re-runs every
			// extension's tab/diagnostic listener. Compare the serialised
			// snapshot to the last one we shipped and bail when they match.
			let LastTabsSerialized = "";

			let TabsFlushTimer: ReturnType<typeof setTimeout> | null = null;

			/** Builds and sends the current tab-group snapshot if it differs from the last sent one. */
			const FlushTabsNow = () => {
				try {
					const Groups: any[] = EditorGroups.groups ?? [];

					const Snapshot = Groups.map((G) => ({
						id: G?.id,
						isActive: G?.id === EditorGroups.activeGroup?.id,
						tabs: (G?.editors ?? []).map((E: any) => ({
							label:
								typeof E?.getName === "function"
									? E.getName()

									: (E?.name ?? ""),
							uri:
								E?.resource?.toString?.() ??
								E?.editorInput?.resource?.toString?.() ??
								"",
						})),
					}));

					// Lightweight dedupe key: group ids + active flags +
					// tab label/uri pairs joined on NUL - cheaper than a
					// full JSON.stringify of the snapshot per event. The
					// SENT payload below is the untouched snapshot.
					const Serialized = Snapshot.map(
						(G) =>
							`${G.id}\u0000${G.isActive ? 1 : 0}\u0000${G.tabs
								.map((T: any) => `${T.label}\u0000${T.uri}`)
								.join("\u0000")}`,
					).join("\u0001");

					if (Serialized === LastTabsSerialized) return;

					LastTabsSerialized = Serialized;

					Invoke("MountainIPCInvoke", {
						method: "sky:editor:tabsChanged",
						params: [{ groups: Snapshot }],
					}).catch(() => {});
				} catch {
					/* swallow */
				}
			};

			// One click fires up to four of the wired events in close
			// succession - coalesce them into a single flush per frame;
			// the snapshot dedupe above stays as the second guard.
			/** Coalesces tab-change events into one `FlushTabsNow` call 16 ms later. */
			const FlushTabs = () => {
				if (TabsFlushTimer !== null) clearTimeout(TabsFlushTimer);

				TabsFlushTimer = setTimeout(() => {
					TabsFlushTimer = null;

					FlushTabsNow();
				}, 16);
			};

			EditorGroups.onDidChangeActiveGroup?.(FlushTabs);

			EditorGroups.onDidAddGroup?.(FlushTabs);

			EditorGroups.onDidRemoveGroup?.(FlushTabs);

			// Wire per-group model changes so opening / closing / moving
			// a tab inside a group triggers FlushTabs. The wiring lasts
			// for the lifetime of the group; new groups inherit the
			// hook via `onDidAddGroup` re-flushing the snapshot.
			//
			// Per-group `onDidMoveEditor` covers the
			// `vscode.window.onDidChangeTextEditorViewColumn` event.
			// Stock VS Code fires when an editor is moved between groups
			// (split-view shuffle, drag-and-drop tab to another column,
			// `View: Move Editor to Group` command). The group's event
			// carries `{editor, target?}` - target identifies the
			// destination group when the move is cross-group.
			/** Sends the destination view column for an editor moved between groups. */
			const NotifyViewColumnChange = (
				MovedEditor: any,

				TargetGroup: any,
			) => {
				try {
					const Uri =
						MovedEditor?.resource?.toString?.() ??
						MovedEditor?.editorInput?.resource?.toString?.() ??
						null;

					if (!Uri) return;

					// Destination group's index → 1-based viewColumn.
					// Fall back to current activeGroup index if target
					// is omitted (intra-group move).
					const DestIdx =
						typeof TargetGroup?.index === "number"
							? TargetGroup.index
							: typeof EditorGroups.activeGroup?.index ===
								  "number"
								? EditorGroups.activeGroup.index
								: 0;

					Invoke("MountainIPCInvoke", {
						method: "sky:editor:viewColumnChanged",
						params: [{ uri: Uri, viewColumn: DestIdx + 1 }],
					}).catch(() => {});
				} catch {
					/* swallow */
				}
			};

			/** Wires tab-change and editor-move listeners onto a group once. */
			const HookGroup = (G: any) => {
				try {
					if (!G || G.__celTabsHooked) return;

					G.__celTabsHooked = true;

					G.onDidModelChange?.(FlushTabs);

					G.onDidMoveEditor?.((E: any) => {
						NotifyViewColumnChange(
							E?.editor ?? null,

							E?.target ?? G,
						);
					});
				} catch {
					/* swallow */
				}
			};

			for (const G of EditorGroups.groups ?? []) HookGroup(G);

			EditorGroups.onDidAddGroup?.(HookGroup);
		}
	} catch {
		/* IEditorGroupsService not yet exposed */
	}

	// ---- editor.revealRange - scroll Monaco to a range ----
	// Mountain emits this when an extension calls
	// `editor.revealRange(range, revealType)`.
	// Payload: `{ uri, range: {startLineNumber, startColumn,
	// endLineNumber, endColumn}, revealType }`, or a 0-based
	// `range.start`/`range.end` fallback.
	// RevealType enum: 0=Simple, 1=Center, 2=CenterIfOutsideViewport,
	// 3=NearTop, 4=NearTopIfOutsideViewport
	await Register(SkyEvent.EditorRevealRange, (Payload: any) => {
		const Services = GetServices();

		const CodeEditorService = (Services as any)?.CodeEditorService;

		if (!CodeEditorService) return;

		const Uri = Payload?.uri;

		const R = Payload?.range;

		const RevealType = Payload?.revealType ?? 1; // Center

		if (!Uri || !R) return;

		const Editors: any[] = CodeEditorService.listCodeEditors?.() ?? [];

		let Matched = false;

		for (const Ed of Editors) {
			try {
				const EdURI = Ed?.getModel?.()?.uri?.toString?.();

				// Full-URI equality only - suffix matching scrolled
				// unrelated editors that merely share a basename.
				if (EdURI !== Uri) continue;

				Matched = true;

				// Payload is 1-based when endLineNumber/endColumn are
				// present; the 0-based `range.end`/`range.start` fallback
				// is converted by adding 1.
				const MonacoRange = {
					endColumn: R?.endColumn ?? (R?.end?.character ?? 0) + 1,
					endLineNumber: R?.endLineNumber ?? (R?.end?.line ?? 0) + 1,
					startColumn:
						R?.startColumn ?? (R?.start?.character ?? 0) + 1,
					startLineNumber:
						R?.startLineNumber ?? (R?.start?.line ?? 0) + 1,
				};

				Ed.revealRange?.(MonacoRange, RevealType);

				break;
			} catch {
				/* skip */
			}
		}

		if (!Matched) {
			ToMountain(
				"sky-bridge",

				`[SkyBridge] editor/revealRange: no editor matches ${Uri}`,
			);
		}
	});
};
