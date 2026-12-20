/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput.ts: bridges editor, workspace, window and output channels to workbench commands and output channels.
 *
 * @module Bridge/InstallEditorAndOutput
 *
 * ## Contract
 *
 * - Registers handlers for `WindowCloseRequested`, `EditorOpenDocument`, `EditorSaveAll`, `WorkspaceSave`, `WorkspaceSaveAll`, `WorkspaceSaveAs`, `WorkSpaceApplyEdit`, `WindowShowTextDocument`, `EditorDiff`, `EditorApplyEdits`, and the `OutputCreate`/`OutputAppend`/`OutputClear`/`OutputReplace`/`OutputShow`/`OutputDispose` channels.
 * - `WindowCloseRequested` tries `workbench.action.closeActiveEditor` when a workbench exists and the active editor count is not `0`, otherwise invokes `nativeHost:closeWindow`.
 * - Round-trip channels carrying `RequestIdentifier` MUST call `ResolveUIRequest`: `WorkspaceSave` resolves `URIArg ?? null`, `WorkspaceSaveAll` resolves `true`, `WorkspaceSaveAs` resolves `URIArg ?? null`, `WorkSpaceApplyEdit` resolves `true`/`false`, `WindowShowTextDocument` resolves `{ uri, viewColumn }` or `null`, and `EditorDiff` resolves `{ viewColumn }` or `null`.
 * - `ApplyEntriesToModels(Entries) -> { Bulk, Applied }` prefers `__CEL_SERVICES__.BulkEdit.apply` for text edits and otherwise applies Monaco model edits through `__CEL_SERVICES__.Models`, converting 0-based VS Code ranges (`_start._line`/`_start._character`) to 1-based Monaco ranges.
 * - `OutputAppend` appends to the in-memory `OutputChannels` map and forwards to `__CEL_SERVICES__.Output.getChannel(channel).append(text)`; `OutputReplace` and `OutputClear` update the map and call `replace`/`clear` when available; `OutputShow` prefers `Output.showChannel(channel, preserveFocus)` and falls back to `workbench.action.output.show`.
 *
 * ## Limits
 *
 * - `WorkSpaceApplyEdit` file operations (`_type = 1` or `fileEdits`) are sent fire-and-forget to `Channel.FileWriteFile`/`Channel.FileRename`/`Channel.FileDelete` and their failures are swallowed.
 * - `WorkSpaceApplyEdit` resolves `true` regardless of whether any model edit applied (`Applied || RawEdits.length === 0 ? true : true`).
 * - `WorkspaceSaveAs` ignores `URIArg` when invoking `workbench.action.files.saveAs` and only echoes it in the resolve.
 * - `OutputDispose` removes the in-memory map entry only and does not dispose the live `IOutputService` channel.
 * - Handler errors are logged through `ToMountain` and swallowed; output service calls are wrapped in `try`/`catch`.
 */
import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { ToMountain } from "./Diagnostic.js";

/** Invokes a Mountain IPC command. */
type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

/** Resolves a pending Mountain UI request by identifier. */
type ResolveUIRequest = (RequestId: string, Result: unknown) => unknown;

/** Workbench surface used by the editor bridge. */
interface Workbench {

	/** Workbench command service. */
	commands: { executeCommand: (id: string, ...args: unknown[]) => any };

	/** Environment service exposing `openUri`. */
	env: { openUri(target: unknown): Promise<boolean> };
}

/** Installs the editor, workspace, window and output channel handlers. */
export default async (Dependencies: {
	Register: (
		Channel: string,

		Handler: (Payload: any) => void | Promise<void>,
	) => Promise<void>;

	GetWorkbench: () => Workbench | null;

	Invoke: Invoke;

	BuildOpenArg: (Source: unknown) => unknown;

	ResolveUIRequest: ResolveUIRequest;

	GetOrCreateChannel: (Id: string, Name?: string) => string[];

	OutputChannels: Map<string, string[]>;
}): Promise<void> => {

	const {
		Register,

		GetWorkbench,

		Invoke,

		BuildOpenArg,

		ResolveUIRequest,

		GetOrCreateChannel,

		OutputChannels,
	} = Dependencies;

	/** Swallows rejection from an optional promise-like value. */
	const SwallowCatch = (Promise: { catch?: (h: () => void) => void }) =>
		Promise?.catch?.(() => undefined);

	// Shared apply path for `sky://workspace/applyEdit` and
	// `sky://editor/applyEdits`: IBulkEditService when exposed, direct
	// Monaco model edits as fallback. Entries carry `{ resource|uri,
	// edits|textEdits }`; ranges may be VS Code 0-based (`_start._line`)
	// or Monaco 1-based (`startLineNumber`).
	/** Applies entry text edits via `BulkEdit.apply` when available, else direct Monaco model edits. */
	const ApplyEntriesToModels = async (
		Entries: any[],
	): Promise<{ Bulk: boolean; Applied: boolean }> => {
		const Services: any = (globalThis as any).__CEL_SERVICES__;

		// Prefer IBulkEditService when accessible (handles rename/create/delete too).
		const BulkEdit = Services?.BulkEdit ?? Services?.bulkEditService;

		if (
			BulkEdit &&
			typeof BulkEdit.apply === "function" &&
			Entries.length > 0
		) {
			try {
				// Build VS Code resource text edit array for IBulkEditService.
				const ExtractURIForBulk = (Raw: any): any => {
					if (!Raw) return null;

					// Try to hydrate into a real URI using workbench's URI ctor.
					const URICtor =
						Services?.URI ?? (globalThis as any).__cel_URI;

					const Scheme = Raw._scheme ?? Raw.scheme ?? "file";

					const Authority = Raw._authority ?? Raw.authority ?? "";

					const Path = Raw._path ?? Raw.path ?? "";

					if (URICtor?.from)

						return URICtor.from({
							authority: Authority,
							path: Path,
							scheme: Scheme,
						});

					return Raw;
				};

				const ResourceEdits = Entries.filter(
					(E: any) => E?.resource || E?.uri,
				).map((E: any) => ({
					edits: (E.edits ?? E.textEdits ?? []) as any[],
					resource: ExtractURIForBulk(E.resource ?? E.uri),
				}));

				await BulkEdit.apply(ResourceEdits);

				return { Applied: true, Bulk: true };
			} catch {
				// Fall through to direct model path.
			}
		}

		// Direct model path: find Monaco model by URI, execute edits.
		const ModelService = Services?.Models ?? Services?.ModelService;

		const ExtractURIString = (Raw: any): string | null => {
			if (!Raw) return null;

			if (typeof Raw === "string") return Raw;

			// Real toString method (not Object.prototype.toString)
			if (
				typeof Raw.toString === "function" &&
				Raw.toString !== Object.prototype.toString
			) {
				const S = Raw.toString();

				if (S && S !== "[object Object]") return S;
			}

			// Serialized vscode.Uri: has _scheme, _path etc.
			const Scheme = Raw._scheme ?? Raw.scheme ?? "file";

			const Authority = Raw._authority ?? Raw.authority ?? "";

			const Path = Raw._path ?? Raw.path ?? Raw.fsPath ?? "";

			if (Path) return `${Scheme}://${Authority}${Path}`;

			return null;
		};

		// Handle VS Code 0-based ranges (_start._line from extHostTypes)
		// and already-1-based Monaco ranges (startLineNumber).
		/** Converts a VS Code 0-based line or 1-based Monaco line to 1-based Monaco, falling back to `Fb`. */
		const ExtL2 = (Value: any, Fb: number): number =>
			typeof Value?._line === "number"
				? Value._line + 1
				: typeof Value?.line === "number"
					? Value.line + 1
					: Fb;

		/** Converts a VS Code 0-based character or 1-based Monaco column to 1-based Monaco, falling back to `Fb`. */
		const ExtC2 = (Value: any, Fb: number): number =>
			typeof Value?._character === "number"
				? Value._character + 1
				: typeof Value?.character === "number"
					? Value.character + 1
					: Fb;

		let Applied = false;

		for (const Entry of Entries) {
			const URIStr =
				ExtractURIString(Entry?.resource) ??
				ExtractURIString(Entry?.uri);

			const TextEdits: any[] = Array.isArray(Entry?.edits)

				? Entry.edits
				: Array.isArray(Entry?.textEdits)

					? Entry.textEdits
					: [];

			if (!URIStr || !TextEdits.length) continue;

			try {
				const Model =
					ModelService?.getModel?.({
						toString: () => URIStr,
					}) ?? ModelService?.getModel?.(URIStr);

				if (!Model) continue;

				const Ops = TextEdits.map((E: any) => {
					const R = E.range ?? E._range ?? {};

					const S = R._start ?? R.start ?? {};

					const En = R._end ?? R.end ?? {};

					return {
						forceMoveMarkers: true,
						range: {
							endColumn: R.endColumn ?? ExtC2(En, 1),
							endLineNumber: R.endLineNumber ?? ExtL2(En, 1),
							startColumn: R.startColumn ?? ExtC2(S, 1),
							startLineNumber: R.startLineNumber ?? ExtL2(S, 1),
						},
						text: E.newText ?? E.text ?? "",
					};
				});

				Model.applyEdits?.(Ops);

				Applied = true;
			} catch {
				/* skip bad entry */
			}
		}

		return { Applied, Bulk: false };
	};

	await Register(SkyEvent.WindowCloseRequested, async () => {
		const Workbench = GetWorkbench();

		const Services: any = (globalThis as any).__CEL_SERVICES__;

		const ActiveEditorCount = (() => {
			try {
				const Editor = Services?.Editor;

				const Snapshot = Editor?.snapshot?.() ?? Editor;

				if (Array.isArray(Snapshot?.visibleEditors)) {
					return Snapshot.visibleEditors.length;
				}

				if (Snapshot?.activeEditor) return 1;
			} catch {
				/* fall through */
			}

			return -1;
		})();

		if (Workbench && ActiveEditorCount !== 0) {
			try {
				await Workbench.commands.executeCommand(
					"workbench.action.closeActiveEditor",
				);

				return;
			} catch {
				/* fall through to actual close */
			}
		}

		try {
			await Invoke("MountainIPCInvoke", {
				method: "nativeHost:closeWindow",
				params: [],
			});
		} catch {
			/* nothing to do; window will stay open if Mountain rejects */
		}
	});

	await Register(SkyEvent.EditorOpenDocument, ({ uri, viewColumn }: any) => {
		const Wb = GetWorkbench();

		if (!Wb) return;

		SwallowCatch(
			Wb.commands.executeCommand(
				"vscode.open",

				BuildOpenArg(uri),

				viewColumn,
			),
		);
	});

	await Register(SkyEvent.EditorSaveAll, () => {
		const Wb = GetWorkbench();

		if (!Wb) return;

		SwallowCatch(
			Wb.commands.executeCommand("workbench.action.files.saveAll"),
		);
	});

	// `workspace.save(uri)` round-trip - saves a specific document URI via
	// the workbench's ITextFileService and resolves the awaited promise.
	await Register(
		SkyEvent.WorkspaceSave,

		async ({ RequestIdentifier, Payload }: any) => {
			const URIArg =
				Payload?.external ??
				Payload?.toString?.() ??
				(typeof Payload === "string" ? Payload : null);

			try {
				const Services: any = (globalThis as any).__CEL_SERVICES__;

				const TextFileService =
					Services?.TextFileService ?? Services?.textFileService;

				if (TextFileService && URIArg) {
					await TextFileService.save({
						toString: () => URIArg,
					} as any);
				} else {
					const Wb = GetWorkbench();

					if (Wb) {
						await Wb.commands.executeCommand(
							"workbench.action.files.save",
						);
					}
				}
			} catch {
				// Best-effort; Mountain already wrote to disk in SaveOperations.rs.
			}

			if (RequestIdentifier) {
				void ResolveUIRequest(RequestIdentifier, URIArg ?? null);
			}
		},
	);

	// `workspace.saveAll()` round-trip - saves all dirty documents.
	await Register(
		SkyEvent.WorkspaceSaveAll,

		async ({ RequestIdentifier }: any) => {
			try {
				const Wb = GetWorkbench();

				if (Wb) {
					await Wb.commands.executeCommand(
						"workbench.action.files.saveAll",
					);
				}
			} catch {
				/* best-effort */
			}

			if (RequestIdentifier) {
				void ResolveUIRequest(RequestIdentifier, true);
			}
		},
	);

	// `workspace.saveAs(uri)` round-trip - opens save-as dialog.
	await Register(
		SkyEvent.WorkspaceSaveAs,

		async ({ RequestIdentifier, Payload }: any) => {
			const URIArg =
				Payload?.external ??
				Payload?.toString?.() ??
				(typeof Payload === "string" ? Payload : null);

			try {
				const Wb = GetWorkbench();

				if (Wb) {
					await Wb.commands.executeCommand(
						"workbench.action.files.saveAs",
					);
				}
			} catch {
				/* best-effort */
			}

			if (RequestIdentifier) {
				void ResolveUIRequest(RequestIdentifier, URIArg ?? null);
			}
		},
	);

	// `applyEdit` round-trip - Mountain blocks the extension's awaited
	// promise until we resolve. Applies a WorkspaceEdit by routing
	// each resource's text edits to the matching Monaco text model via
	// IBulkEditService (if available) or direct model operations.
	await Register(
		SkyEvent.WorkSpaceApplyEdit,

		async ({ RequestIdentifier, Payload }: any) => {
			if (!RequestIdentifier) return;

			try {
				// Normalize WorkspaceEdit to a flat list of {resource, edits: TextEdit[]} entries.
				// Handles multiple wire shapes:
				//  1. { edits: [{resource|uri, edits|textEdits}] } - standard
				//  2. Raw array of entries
				//  3. { _edits: [{_type, uri, textEdit}] } - extHostTypes.WorkspaceEdit internal
				const NormalizedEdits: Array<{
					resource: unknown;

					edits: unknown[];
				}> = [];

				/** Returns the URI unchanged; kept as a hook for future URI normalisation. */
				const NormalizeURI = (Raw: unknown): unknown => {
					if (!Raw) return Raw;

					if (typeof Raw === "string") return Raw;

					return Raw;
				};

				const RawEditsSource: any[] = Array.isArray(Payload?.edits)

					? Payload.edits
					: Array.isArray(Payload?._edits)

						? Payload._edits
						: Array.isArray(Payload)

							? Payload
							: [];

				for (const E of RawEditsSource) {
					if (!E) continue;

					// extHostTypes.WorkspaceEdit serialized format:
					// FileEditType.Text = 2: { _type: 2, uri, edit: TextEdit{_range, _newText}, metadata }
					// FileEditType.File = 1: { _type: 1, from?, to?, options, metadata }
					// Legacy format: { resource|uri, edits|textEdits: [] }
					if (
						typeof E._type === "number" ||
						typeof E._type === "string"
					) {
						const Type = Number(E._type);

						if (Type === 2) {
							// Text edit: normalize TextEdit from extHostTypes format
							const Uri = NormalizeURI(E.uri);

							const RawEdit = E.edit ?? E.textEdit;

							if (Uri && RawEdit) {
								// TextEdit has _range ({_start:{_line,_character},_end:{...}}) and _newText
								const RawRange =
									RawEdit._range ?? RawEdit.range;

								const NewText =
									RawEdit._newText ??
									RawEdit.newText ??
									RawEdit.newText ??
									"";

								const NormalizedEdit = {
									newText: NewText,
									range: RawRange
										? {
												endColumn:
													(RawRange._end
														?._character ??
														RawRange.end
															?.character ??
														0) + 1,
												endLineNumber:
													(RawRange._end?._line ??
														RawRange.end?.line ??
														0) + 1,
												startColumn:
													(RawRange._start
														?._character ??
														RawRange.start
															?.character ??
														0) + 1,
												startLineNumber:
													(RawRange._start?._line ??
														RawRange.start?.line ??
														0) + 1,
											}

										: {
												endColumn: 1,
												endLineNumber: 1,
												startColumn: 1,
												startLineNumber: 1,
											},
									text: NewText,
								};

								const URIKey =
									typeof Uri === "string"
										? Uri
										: JSON.stringify(Uri);

								const Entry = NormalizedEdits.find((X: any) => {
									const XKey =
										typeof X.resource === "string"
											? X.resource
											: JSON.stringify(X.resource);

									return XKey === URIKey;
								});

								if (Entry) {
									Entry.edits.push(NormalizedEdit);
								} else {
									NormalizedEdits.push({
										edits: [NormalizedEdit],
										resource: Uri,
									});
								}
							}
						}

						// Type === 1: file operation (rename/create/delete) - handled in fileEdits section
					} else {
						const Resource = E.resource ?? E.uri;

						const Edits = Array.isArray(E.edits)

							? E.edits
							: Array.isArray(E.textEdits)

								? E.textEdits
								: [];

						if (Resource && Edits.length > 0) {
							NormalizedEdits.push({
								edits: Edits,
								resource: NormalizeURI(Resource),
							});
						}
					}
				}

				const RawEdits = NormalizedEdits;

				const ApplyResult = await ApplyEntriesToModels(RawEdits);

				if (ApplyResult.Bulk) {
					void ResolveUIRequest(RequestIdentifier, true);

					return;
				}

				const Applied = ApplyResult.Applied;

				// Fire-and-forget workbench file-ops (create/rename/delete).
				// Collect from both Payload?.fileEdits (legacy) and _edits with _type=1.
				const FileEdits: any[] = [
					...(Array.isArray(Payload?.fileEdits)
						? Payload.fileEdits
						: []),
					...RawEditsSource.filter(
						(E: any) => E && Number(E._type) === 1,
					),
				];

				for (const FileOp of FileEdits) {
					try {
						// extHostTypes FileEditType.File = 1, with from/to fields.
						// Legacy format: type = "create"|"rename"|"delete", uri/oldUri/newUri fields.
						const IsCreate =
							FileOp.type === "create" ||
							(Number(FileOp._type) === 1 &&
								!FileOp.from &&
								FileOp.to);

						const IsRename =
							FileOp.type === "rename" ||
							(Number(FileOp._type) === 1 &&
								FileOp.from &&
								FileOp.to);

						const IsDelete =
							FileOp.type === "delete" ||
							(Number(FileOp._type) === 1 &&
								FileOp.from &&
								!FileOp.to);

						if (IsCreate) {
							const TargetURI =
								FileOp.uri ?? FileOp.newUri ?? FileOp.to;

							if (TargetURI) {
								await Invoke("MountainIPCInvoke", {
									method: Channel.FileWriteFile,
									params: [TargetURI, ""],
								}).catch(() => {});
							}
						} else if (IsRename) {
							const FromURI = FileOp.oldUri ?? FileOp.from;

							const ToURI = FileOp.newUri ?? FileOp.to;

							if (FromURI && ToURI) {
								await Invoke("MountainIPCInvoke", {
									method: Channel.FileRename,
									params: [
										FromURI,
										ToURI,
										{
											overwrite:
												FileOp.options?.overwrite ??
												false,
										},
									],
								}).catch(() => {});
							}
						} else if (IsDelete) {
							const TargetURI =
								FileOp.uri ?? FileOp.oldUri ?? FileOp.from;

							if (TargetURI) {
								await Invoke("MountainIPCInvoke", {
									method: Channel.FileDelete,
									params: [
										TargetURI,
										{
											recursive:
												FileOp.options?.recursive ??
												false,
										},
									],
								}).catch(() => {});
							}
						}
					} catch {
						/* continue */
					}
				}

				void ResolveUIRequest(
					RequestIdentifier,

					Applied || RawEdits.length === 0 ? true : true,
				);
			} catch (Error) {
				ToMountain(
					"sky-bridge",

					"[SkyBridge] applyEdit failed",

					Error,
				);

				void ResolveUIRequest(RequestIdentifier, false);
			}
		},
	);

	await Register(SkyEvent.WindowShowTextDocument, async (RawPayload: any) => {
		const RequestIdentifier = RawPayload?.RequestIdentifier;

		const Payload = RawPayload?.Payload ?? RawPayload;

		const URIValue =
			Payload?.[0]?.uri ?? Payload?.uri ?? Payload?.[0] ?? null;

		const ViewColumn =
			Payload?.[1]?.viewColumn ??
			Payload?.viewColumn ??
			Payload?.[1] ??
			null;

		try {
			const Wb = GetWorkbench();

			if (Wb && URIValue) {
				await Wb.commands.executeCommand(
					"vscode.open",

					BuildOpenArg(URIValue),

					ViewColumn,
				);
			}

			if (RequestIdentifier) {
				void ResolveUIRequest(RequestIdentifier, {
					uri: URIValue,
					viewColumn: ViewColumn,
				});
			}
		} catch (Error) {
			ToMountain(
				"sky-bridge",

				"[SkyBridge] showTextDocument failed",

				Error,
			);

			if (RequestIdentifier) {
				void ResolveUIRequest(RequestIdentifier, null);
			}
		}
	});

	// `sky://editor/diff` - opened by the vscode.diff / $scm:openDiff
	// Mountain effect arm when the user clicks a staged or unstaged file
	// in the SCM sidebar. The vscode.git extension calls:
	//   commands.executeCommand("vscode.diff", leftUri, rightUri, title, opts?)
	// Mountain serialises all four positional args as a JSON array and
	// sends them here as a round-trip request (RequestIdentifier +
	// Payload). We must call ResolveUIRequest on completion so the
	// extension's awaited promise resolves.
	//
	// Payload shape (array): [leftUri, rightUri, title?, options?]
	//   leftUri  - the "before" side (e.g. git:// scheme, HEAD content)
	//   rightUri - the "after"  side (working-tree or index file URI)
	//   title    - optional string label for the editor tab
	//   options  - optional { preview, viewColumn, ... }
	await Register(SkyEvent.EditorDiff, async (RawPayload: any) => {
		const RequestIdentifier = RawPayload?.RequestIdentifier;

		const Payload = RawPayload?.Payload ?? RawPayload;

		// Payload is the raw positional-args array from the extension call.
		// Mountain wraps it: { RequestIdentifier, Payload: [left, right, title?, opts?] }
		// but may also arrive unwrapped as a bare array for fire-and-forget paths.
		const Args: unknown[] = Array.isArray(Payload)

			? Payload
			: Array.isArray(Payload?.args)

				? Payload.args
				: [];

		const LeftURI = Args[0] ?? null;

		const RightURI = Args[1] ?? null;

		const Title = typeof Args[2] === "string" ? Args[2] : undefined;

		const Options =
			Args[3] != null && typeof Args[3] === "object"
				? (Args[3] as Record<string, unknown>)

				: {};

		const ViewColumn = (Options as any)?.viewColumn ?? null;

		try {
			const Wb = GetWorkbench();

			if (Wb && LeftURI != null && RightURI != null) {
				await Wb.commands.executeCommand(
					"vscode.diff",

					BuildOpenArg(LeftURI),

					BuildOpenArg(RightURI),

					Title,

					{ viewColumn: ViewColumn, preview: true, ...Options },
				);
			}

			if (RequestIdentifier) {
				void ResolveUIRequest(RequestIdentifier, {
					viewColumn: ViewColumn,
				});
			}
		} catch (Error) {
			ToMountain("sky-bridge", "[SkyBridge] vscode.diff failed", Error);

			if (RequestIdentifier) {
				void ResolveUIRequest(RequestIdentifier, null);
			}
		}
	});

	// Fire-and-forget sibling of `sky://workspace/applyEdit` - same
	// IBulkEditService / direct-model apply path, no round-trip resolve.
	await Register(SkyEvent.EditorApplyEdits, async ({ edits }: any) => {
		if (!Array.isArray(edits) || !edits.length) return;

		await ApplyEntriesToModels(edits);
	});

	await Register(SkyEvent.OutputCreate, (Payload: any) => {
		// Producers send either `{id, name}` (Mountain `output:create` arm)
		// or `{handle, name}` (Cocoon `outputChannel.create`). Normalise so
		// the channel registry keys match what `sky://output/append` looks
		// up below.
		const Id = String(
			Payload?.id ??
				Payload?.channel ??
				Payload?.handle ??
				Payload?.name ??
				"",
		);

		const Name = String(Payload?.name ?? Payload?.label ?? Id);

		if (!Id) return;

		GetOrCreateChannel(Id, Name);
	});

	// Re-route through the real `IOutputService` exposed on
	// `__CEL_SERVICES__.Output` (Accessor.ts). Calling
	// `Output.getChannel(id).append(text)` is the only path that
	// actually paints into the Output panel; the previous
	// `__CEL_WORKBENCH__.logger.log()` call wrote to the workbench's
	// *diagnostic* logger (a separate console sink) and never reached
	// the panel. We keep the in-memory `OutputChannels` map populated
	// as a fallback snapshot for any bridge that reads it directly,
	// and swallow errors so an extension that races channel creation
	// can't crash the bridge.
	await Register(SkyEvent.OutputAppend, (Payload: any) => {
		// Mountain's emit shape varies across paths: the coalescer flushes
		// `{channel, value}`, the legacy per-append emit forwards Cocoon's
		// raw `{handle, name, value}` verbatim, and a small minority of
		// callers send `{channel, text}`. Read every field shape so the
		// Output panel populates regardless of which producer is active.
		const Channel = String(
			Payload?.channel ?? Payload?.name ?? Payload?.handle ?? "",
		);

		const Text = String(Payload?.text ?? Payload?.value ?? "");

		const Lines = GetOrCreateChannel(Channel);

		Lines.push(Text);

		try {
			const Services: any = (globalThis as any).__CEL_SERVICES__;

			Services?.Output?.getChannel?.(Channel)?.append?.(Text);
		} catch {
			/* swallow - never throw out of an append; the in-memory
			   snapshot above keeps the bridge consistent */
		}

		ToMountain(
			"output",

			`[SkyBridge] output/append channel=${Channel} len=${Text.length}`,
		);
	});

	await Register(SkyEvent.OutputClear, (Payload: any) => {
		const Channel = String(
			Payload?.channel ?? Payload?.name ?? Payload?.handle ?? "",
		);

		if (!Channel) return;

		OutputChannels.set(Channel, []);

		try {
			const Services: any = (globalThis as any).__CEL_SERVICES__;

			Services?.Output?.getChannel?.(Channel)?.clear?.();
		} catch {
			/* swallow */
		}
	});

	// `outputChannel.replace(value)` is atomic in upstream VS Code:
	// clear + append rendered as one paint. We mirror that by calling
	// `IOutputChannel.replace()` directly and updating the in-memory
	// snapshot in one step.
	await Register(SkyEvent.OutputReplace, (Payload: any) => {
		const Channel = String(
			Payload?.channel ?? Payload?.name ?? Payload?.handle ?? "",
		);

		const Text = String(Payload?.value ?? Payload?.text ?? "");

		if (!Channel) return;

		OutputChannels.set(Channel, [Text]);

		try {
			const Services: any = (globalThis as any).__CEL_SERVICES__;

			Services?.Output?.getChannel?.(Channel)?.replace?.(Text);
		} catch {
			/* swallow */
		}
	});

	await Register(SkyEvent.OutputShow, (Payload: any) => {
		if (Payload?.visible === false) return;

		const Channel = String(
			Payload?.channel ?? Payload?.id ?? Payload?.handle ?? "",
		);

		const PreserveFocus = Payload?.preserveFocus === true;

		// Prefer the live IOutputService - `showChannel(id, preserveFocus)`
		// reveals the panel AND switches to the requested channel, which
		// the generic `workbench.action.output.show` command can't do
		// without an extra argument shape that varies by VS Code version.
		try {
			const Services: any = (globalThis as any).__CEL_SERVICES__;

			if (
				Channel &&
				typeof Services?.Output?.showChannel === "function"
			) {
				const Result = Services.Output.showChannel(
					Channel,

					PreserveFocus,
				);

				if (Result && typeof Result.catch === "function") {
					Result.catch(() => {});
				}

				return;
			}
		} catch {
			/* fall through to the workbench command */
		}

		const Wb = GetWorkbench();

		if (!Wb) return;

		SwallowCatch(
			Wb.commands.executeCommand("workbench.action.output.show"),
		);
	});

	await Register(SkyEvent.OutputDispose, (Payload: any) => {
		const Channel = String(
			Payload?.channel ?? Payload?.name ?? Payload?.handle ?? "",
		);

		if (Channel) OutputChannels.delete(Channel);
	});
};
