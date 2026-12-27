/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput.ts: bridges editor, workspace, window and output channels to workbench commands and output channels.
 *
 * @module Bridge/InstallEditorAndOutput
 *
 * ## Contract
 *
 * - Registers handlers for `WindowCloseRequested`, `EditorOpenDocument`, `EditorSaveAll`, `WorkspaceSave`, `WorkspaceSaveAll`, `WorkspaceSaveAs`, `WorkSpaceApplyEdit`, `WindowShowTextDocument`, `EditorDiff`, `EditorApplyEdits`, and the `OutputCreate`/`OutputAppend`/`OutputClear`/`OutputReplace`/`OutputShow`/`OutputHide`/`OutputDispose` channels.
 * - `WindowCloseRequested` tries `workbench.action.closeActiveEditor` when a workbench exists and the active editor count is not `0`, otherwise invokes `nativeHost:closeWindow`.
 * - Round-trip channels carrying `RequestIdentifier` MUST call `ResolveUIRequest`: `WorkspaceSave` resolves the URI returned by `ITextFileService.save(URI)` (as a string) or `URIArg ?? null`, `WorkspaceSaveAll` resolves `true`, `WorkspaceSaveAs` resolves the target URI returned by `ITextFileService.saveAs(source)` (as a string) or `URIArg ?? null`, `WorkSpaceApplyEdit` resolves `true`/`false`, `WindowShowTextDocument` resolves `{ editorId, uri, viewColumn, preserveFocus }` or `null`, and `EditorDiff` resolves `{ viewColumn }` or `null`.
 * - `EditorOpenDocument` is wrapper-aware: it accepts Mountain's round-trip `{ RequestIdentifier, Payload }` envelope with `Payload = { uri, viewColumn }` (or `[uri, viewColumn]`) and the bare `{ uri, viewColumn }` object emitted by deep-link/workspace paths, and always calls `ResolveUIRequest` exactly once when a `RequestIdentifier` is present. It routes external schemes (`http`, `https`, `mailto`, `ftp`, `tel`, `callto`, `ssh`, `slack`, `teams`, `zoommtg`, `x-github-client`, `github-windows`, `vsls`, ...) through Mountain's `nativeHost:openExternal` and returns `true`/`false`, and routes `file`, `untitled` and other schemes through the renderer's `_workbench.open` with `BuildOpenArg(OpenDocumentTarget(uri))` (lifting `scheme:path` strings such as `untitled:Untitled-1` into URI components) and `[EditorGroupColumn, { preserveFocus: false }]` (1-based `viewColumn` converted to the 0-based column, active when absent), falling back to the partial `vscode.open` command when `_workbench.open` is unavailable; it resolves `true` after dispatching (or `false` when no URI/workbench exists). State machine: `OpenRequested` -> `Routed(External|Editor)` -> `Opened`/`Resolved`; a round-trip request can never be left pending by this handler.
 * - `WindowShowTextDocument` accepts `{ RequestIdentifier, Payload }` with `Payload` either `{ uri, viewColumn, preserveFocus, selection, pinned, position, options }` or `[uri, options]` (the ext-host `TextDocumentShowOptions` shape), opens external schemes through `OpenExternalUri`, and otherwise calls the renderer's `_workbench.open` with `BuildOpenArg(OpenDocumentTarget(uri))` and `[EditorGroupColumn, options]` (0-based position from the 1-based `viewColumn`, `-2` = `Beside`, active when absent; `preserveFocus`, `pinned` and `selection` forwarded), falling back to the partial `vscode.open` command when `_workbench.open` is unavailable. It resolves `{ editorId, uri, viewColumn, preserveFocus }` after the command, where `editorId` is the workbench tab id `<groupId>~<editorId>-<typeId>-<uri>` when computable (`Protocol/Relay` maps the URI to the ext-host editor id), or `null` on failure/no URI. State machine: `OpenRequested` -> `EditorShown` -> `EditorIDReturned`.
 * - `WorkspaceSave` accepts a URI payload (a string, `{ uri }`/`{ external }`, a URIComponents object or a URI instance) and a notebook save payload `{ uri, bytes, versionId, viewType }` from Mountain's `MainThreadNotebooks` (`trySaveNotebook` serializes through `ExtHostNotebook$notebookToData`): when `bytes` is a base64 string it decodes them and writes through `IFileService.writeFile(URI.revive(uri), VSBuffer.wrap(bytes))`; otherwise it saves the requested resource through `ITextFileService.save(URI)` looked up as `TextFileService`, `textFileService` or `TextFile`. State machine: `SaveRequested` (payload URI) -> `TargetResolved` (workbench `URI`) -> `Saved` (`ITextFileService.save(URI)` result); the active-editor `workbench.action.files.save` fallback runs only when the payload carries no URI.
 * - `ApplyEntriesToModels(Entries) -> { Bulk, Applied }` prefers `__CEL_SERVICES__.BulkEdit.apply` for text edits and otherwise applies Monaco model edits through `__CEL_SERVICES__.Models`, converting 0-based VS Code ranges (`_start._line`/`_start._character`) to 1-based Monaco ranges.
 * - `WorkSpaceApplyEdit` resolves `true` when every text edit was applied (or there were no text edits) and every workbench file operation succeeded, and `false` when a text edit or file operation failed; a malformed file-op entry with no URI is skipped.
 * - `OutputAppend` appends to the in-memory `OutputChannels` map and forwards to `__CEL_SERVICES__.Output.getChannel(channel).append(text)`; `OutputReplace` and `OutputClear` update the map and call `replace`/`clear` when available; `OutputShow` prefers `Output.showChannel(channel, preserveFocus)` and falls back to `workbench.action.output.show`.
 * - `OutputHide` resolves the channel from `channel`/`name`/`handle`; when it is the active output channel and the Output view is visible, it closes the view through `IViewsService.closeView("workbench.panel.output")` (the same effect as upstream `MainThreadOutputService.$close`), then relays `cel:output:hide`.
 * - `OutputHide` intentionally does not call a channel-hide API: upstream `MainThreadOutputService.$close` only closes the Output view when the hidden channel is active and visible, and `IOutputService` exposes no `hideChannel`; the channel and its buffer stay alive for a later reveal.
 *
 * ## Limits
 *
 * - `WorkSpaceApplyEdit` file operations (`_type = 1` or `fileEdits`) are awaited one by one and sent to `Channel.FileWriteFile`/`Channel.FileRename`/`Channel.FileDelete`; a rejected invoke marks the edit failed and the resolve becomes `false`. A file op whose URI field is missing is skipped without marking failure. Text edits and file operations from `_edits` are applied in ext-host order as contiguous text batches separated by file operations, so a `WorkspaceEdit` that mixes `IBulkEditService.apply` text edits with create/rename/delete operations applies both and resolves `true` only when every text batch and file operation succeeded; legacy `fileEdits` are appended after the `_edits` stream.
 * - `WorkspaceSaveAs` resolves the requested payload URI into the workbench `URI` and calls `ITextFileService.saveAs(source)` (the compiled `saveAs(source, target?, options?)` shape) when the service and `URI` are present; it never falls back to `workbench.action.files.saveAs` when a URI was requested, because that command acts on the active editor and ignores the requested URI. State machine: `SaveRequested` (payload URI) -> `TargetResolved` (source workbench `URI`) -> `Saved` (target URI returned by `saveAs`); the active-editor fallback runs only when the payload carries no URI. When `saveAs` returns `undefined` (cancelled) or the service is unavailable, the resolve carries `URIArg` and no other file is saved.
 * - `OutputDispose` removes the in-memory map entry and disposes the live `IOutputService` channel when the exposed channel object has `dispose()`.
 * - `OutputHide` does not dispose or clear the channel; its content stays in the in-memory map and the live channel. When `IOutputService`/`IViewsService` are not exposed it only relays `cel:output:hide`; when the view is already closed or another channel is active it leaves the view alone and only relays the event.
 * - Handler errors are logged through `ToMountain` and swallowed; output service calls are wrapped in `try`/`catch`.
 * - `EditorOpenDocument` resolves after dispatching `_workbench.open` (or its `vscode.open` fallback), so a workbench command failure is not reflected in the resolved value; the external route awaits `nativeHost:openExternal` and resolves `false` on rejection.
 */
import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import ToMountain from "./Diagnostic.js";

import { Relay } from "./Relay.js";

/** Invokes a Mountain IPC command. */
type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

/** Resolves a pending Mountain UI request by identifier. */
type ResolveUIRequest = (RequestID: string, Result: unknown) => unknown;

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

	GetOrCreateChannel: (ID: string, Name?: string) => string[];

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

					if (URICtor?.from)
						return URICtor.from({
							authority: Raw._authority ?? Raw.authority ?? "",
							path: Raw._path ?? Raw.path ?? "",
							scheme: Scheme,
						});

					return Raw;
				};

				await BulkEdit.apply(
					Entries.filter((E: any) => E?.resource || E?.uri).map(
						(E: any) => ({
							edits: (E.edits ?? E.textEdits ?? []) as any[],
							resource: ExtractURIForBulk(E.resource ?? E.uri),
						}),
					),
				);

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

				Model.applyEdits?.(
					TextEdits.map((E: any) => {
						const R = E.range ?? E._range ?? {};

						const S = R._start ?? R.start ?? {};

						const En = R._end ?? R.end ?? {};

						return {
							forceMoveMarkers: true,
							range: {
								endColumn: R.endColumn ?? ExtC2(En, 1),
								endLineNumber: R.endLineNumber ?? ExtL2(En, 1),
								startColumn: R.startColumn ?? ExtC2(S, 1),
								startLineNumber:
									R.startLineNumber ?? ExtL2(S, 1),
							},
							text: E.newText ?? E.text ?? "",
						};
					}),
				);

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

		if (
			Workbench &&
			(() => {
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
			})() !== 0
		) {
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

	// `sky://editor/openDocument` - shared by Mountain's `WindowUI` openUri
	// round-trip and the fire-and-forget deep-link/workspace emitters. External
	// schemes go to the OS opener through Mountain's `nativeHost:openExternal`;
	// `file`, `untitled` and other schemes open in the workbench. State machine:
	// OpenRequested -> Routed(External|Editor) -> Opened/Resolved.
	// Keep in sync with `IsExternalOpenScheme` in
	// `Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/WindowUI/OpenUri/IsExternalOpenScheme.rs`.
	const EditorOpenExternalSchemes = new Set([
		"http",

		"https",

		"mailto",

		"ftp",

		"ftps",

		"tel",

		"callto",

		"sms",

		"ssh",

		"slack",

		"teams",

		"zoommtg",

		"x-github-client",

		"github-windows",

		"vsls",
	]);

	/** Renders a URI-shaped value (string, URI components or `{ uri }` wrapper) as text. */
	const OpenDocumentUriText = (Value: any): string => {
		if (Value === null || Value === undefined) return "";

		if (typeof Value === "string") return Value;

		if (typeof Value !== "object") return "";

		for (const Key of ["external", "value", "href", "_formatted"]) {
			const Candidate = Value[Key];

			if (typeof Candidate === "string" && Candidate.length > 0) {
				return Candidate;
			}
		}

		if (Value.uri !== undefined && Value.uri !== null) {
			const Inner = OpenDocumentUriText(Value.uri);

			if (Inner) return Inner;
		}

		const Scheme = Value.scheme ?? Value._scheme ?? "";

		if (typeof Scheme !== "string" || !Scheme) return "";

		const Authority = Value.authority ?? Value._authority ?? "";

		const Path = Value.path ?? Value._path ?? "";

		const Query = Value.query ?? Value._query ?? "";

		const Fragment = Value.fragment ?? Value._fragment ?? "";

		let Text = `${Scheme}:`;

		if (Authority) Text += `//${Authority}`;

		if (Path) {
			if (Authority && !Path.startsWith("/")) Text += "/";

			Text += Path;
		}

		if (Query) Text += `?${Query}`;

		if (Fragment) Text += `#${Fragment}`;

		return Text;
	};

	/** Lowercase scheme of a URI string (text before the first `:`). */
	const OpenDocumentScheme = (URI: string): string =>
		(URI.split(":", 1)[0] ?? "").trim().toLowerCase();

	/**
	 * Lifts a `scheme:path` string (e.g. `untitled:Untitled-1`) into URI
	 * components so `BuildOpenArg` does not treat it as a plain file path;
	 * `://` strings and objects already carry their parts.
	 */
	const OpenDocumentTarget = (Value: any): any => {
		if (
			typeof Value !== "string" ||
			Value.includes("://") ||
			/^[a-zA-Z]:[\\/]/.test(Value)
		) {
			return Value;
		}

		const Match =
			/^([a-zA-Z][a-zA-Z0-9+.-]*):([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/.exec(
				Value,
			);

		if (!Match) return Value;

		return {
			authority: "",

			fragment: Match[4] ?? "",

			path: Match[2],

			query: Match[3] ?? "",

			scheme: Match[1],
		};
	};

	/** Opens an external URI through Mountain's `NativeHost/OpenExternal`. */
	const OpenExternalUri = async (URI: string): Promise<boolean> => {
		try {
			return (
				(await Invoke("MountainIPCInvoke", {
					method: "nativeHost:openExternal",
					params: [URI],
				})) !== false
			);
		} catch (Error) {
			ToMountain("sky-bridge", "[SkyBridge] openExternal failed", Error);

			return false;
		}
	};

	await Register(SkyEvent.EditorOpenDocument, async (RawPayload: any) => {
		// Round-trip requests from Mountain's WindowUI arrive wrapped as
		// `{ RequestIdentifier, Payload }`; deep-link/workspace emitters send the
		// bare `{ uri, viewColumn }` object. Normalize both shapes.
		const RequestIdentifier =
			typeof RawPayload?.RequestIdentifier === "string"
				? RawPayload.RequestIdentifier
				: undefined;

		const Payload = RawPayload?.Payload ?? RawPayload;

		const URIValue = Array.isArray(Payload)
			? Payload[0]
			: typeof Payload === "string"
				? Payload
				: (Payload?.uri ?? Payload?.[0] ?? null);

		const ViewColumn = Array.isArray(Payload)
			? (Payload[1]?.viewColumn ?? Payload[1] ?? null)
			: typeof Payload === "string"
				? null
				: (Payload?.viewColumn ?? Payload?.[1]?.viewColumn ?? null);

		let Resolved = false;

		const Resolve = (Result: unknown): void => {
			if (Resolved) return;

			Resolved = true;

			if (RequestIdentifier) {
				void ResolveUIRequest(RequestIdentifier, Result);
			}
		};

		try {
			const URIString = OpenDocumentUriText(URIValue);

			if (!URIString) {
				Resolve(false);

				return;
			}

			if (EditorOpenExternalSchemes.has(OpenDocumentScheme(URIString))) {
				// Routed(External): the OS opener owns the URI; no editor tab.
				const Opened = await OpenExternalUri(URIString);

				Resolve(Opened);

				return;
			}

			// Routed(Editor): file, untitled and other schemes open in the
			// workbench. `vscode.open` is the renderer-side partial command that
			// forwards only the URI, so call `_workbench.open` with the
			// converted `[EditorGroupColumn, TextEditorOpenOptions]` pair and
			// fall back to the partial command on older workbenches. Fire the
			// open without blocking the resolve so a slow workbench command
			// cannot leave Mountain's UI request pending.
			const Wb = GetWorkbench();

			if (!Wb) {
				Resolve(false);

				return;
			}

			const Target = BuildOpenArg(OpenDocumentTarget(URIValue));

			void Promise.resolve(
				Wb.commands.executeCommand("_workbench.open", Target, [
					ViewColumn === null
						? -1
						: ViewColumn >= 1
							? ViewColumn - 1
							: ViewColumn,

					{ preserveFocus: false },
				]),
			)
				.catch(() =>
					Promise.resolve(
						Wb.commands.executeCommand(
							"vscode.open",

							Target,

							ViewColumn === null ? undefined : ViewColumn,
						),
					),
				)
				.catch(() => {});

			Resolve(true);
		} catch (Error) {
			ToMountain("sky-bridge", "[SkyBridge] openDocument failed", Error);

			Resolve(false);
		}
	});

	await Register(SkyEvent.EditorSaveAll, () => {
		const Wb = GetWorkbench();

		if (!Wb) return;

		SwallowCatch(
			Wb.commands.executeCommand("workbench.action.files.saveAll"),
		);
	});

	// Extracts the requested URI from a save/saveAs payload. Mountain's
	// `$save(uriComponents, { saveAs })` relay sends a URIComponents object,
	// notebook saves send `{ uri, bytes }`, and older emitters send a bare
	// string, `{ external }` or a URI instance with a custom `toString`.
	// `[object Object]` is never a URI.
	const ExtractSaveURIArg = (Payload: any): any => {
		if (Payload === null || Payload === undefined) return null;

		if (typeof Payload === "string") return Payload;

		if (Array.isArray(Payload)) {
			return Payload.length > 0 ? ExtractSaveURIArg(Payload[0]) : null;
		}

		if (typeof Payload !== "object") return null;

		if (Payload.uri !== undefined) return Payload.uri;

		if (Payload.external !== undefined) return Payload.external;

		if (typeof Payload.href === "string") return Payload.href;

		if (
			typeof Payload.scheme === "string" &&
			typeof Payload.path === "string"
		) {
			return Payload;
		}

		if (
			typeof Payload.toString === "function" &&
			Payload.toString !== Object.prototype.toString
		) {
			return Payload.toString();
		}

		return null;
	};

	// Hydrates a save/saveAs URI argument into the workbench's own `URI`.
	// `ITextFileService.save`/`saveAs` key their model maps by
	// scheme/authority/path, so a string or a look-alike `{ toString }` object
	// never matches the open editor.
	const ResolveSaveResource = (Raw: any, URI: any): any => {
		if (Raw === null || Raw === undefined || !URI) return undefined;

		try {
			if (typeof Raw === "string") {
				if (typeof URI.parse === "function") {
					return !/^[a-zA-Z]:[\\/]/.test(Raw) &&
						/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(Raw)
						? URI.parse(Raw)
						: (URI.file?.(Raw) ?? URI.parse(Raw));
				}

				return undefined;
			}

			if (typeof URI.revive === "function") {
				const Revived = URI.revive(Raw);

				if (Revived) return Revived;
			}
		} catch {
			/* fall through to URI.from */
		}

		try {
			if (typeof Raw === "object" && typeof URI.from === "function") {
				return URI.from({
					authority: Raw.authority ?? Raw._authority ?? "",

					fragment: Raw.fragment ?? Raw._fragment ?? "",

					path: Raw.path ?? Raw._path ?? "",

					query: Raw.query ?? Raw._query ?? "",

					scheme: Raw.scheme ?? Raw._scheme ?? "file",
				});
			}
		} catch {
			/* unparseable URI */
		}

		return undefined;
	};

	// `workspace.save(uri)` round-trip - saves a specific document URI via
	// the workbench's ITextFileService and resolves the awaited promise.
	// SaveRequested (payload URI) -> TargetResolved (URI instance) -> Saved
	// (`ITextFileService.save(URI)` result). The active-editor command is
	// only used when the request carries no URI at all.
	await Register(
		SkyEvent.WorkspaceSave,

		async ({ RequestIdentifier, Payload }: any) => {
			const URIArg = ExtractSaveURIArg(Payload);

			const NotebookBytes =
				Payload && typeof Payload === "object"
					? (Payload.bytes ?? Payload.notebookBytes)
					: undefined;

			let Resolved: unknown = URIArg ?? null;

			try {
				const Services: any = (globalThis as any).__CEL_SERVICES__;

				const FileService = Services?.File ?? Services?.FileService;

				const URI = Services?.URI ?? (globalThis as any).__cel_URI;

				const VSBuffer = Services?.VSBuffer;

				const TextFileService =
					Services?.TextFileService ??
					Services?.textFileService ??
					Services?.TextFile;

				const Resource = ResolveSaveResource(URIArg, URI);

				if (
					typeof NotebookBytes === "string" &&
					NotebookBytes.length > 0 &&
					URIArg &&
					FileService &&
					typeof FileService.writeFile === "function" &&
					URI &&
					VSBuffer
				) {
					// Notebook save: Mountain already serialized the document
					// through `ExtHostNotebook$notebookToData`; write the real
					// bytes through the workbench file service.
					const Binary = atob(NotebookBytes);

					const Bytes = new Uint8Array(Binary.length);

					for (let Index = 0; Index < Binary.length; Index++) {
						Bytes[Index] = Binary.charCodeAt(Index);
					}

					await FileService.writeFile(
						Resource ?? URIArg,

						VSBuffer.wrap(Bytes),
					);
				} else if (
					TextFileService &&
					typeof TextFileService.save === "function" &&
					Resource
				) {
					// TargetResolved -> Saved: `save(URI)` matches the model
					// map by scheme/authority/path, so it needs a real URI.
					// `force: true` mirrors upstream `$save(uri, { saveAs:
					// false })`, which saves even a clean model.
					const Saved = await TextFileService.save(Resource, {
						force: true,
					});

					if (Saved !== undefined && Saved !== null) {
						Resolved =
							typeof Saved.toString === "function"
								? Saved.toString()
								: String(Saved);
					}
				} else if (!URIArg) {
					// No URI requested: the active editor is the only target.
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
				void ResolveUIRequest(RequestIdentifier, Resolved);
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

	// `workspace.saveAs(uri)` round-trip - saves the requested document URI
	// under a new target through `ITextFileService.saveAs(source)`, which
	// prompts for (or receives) the target and returns the target URI.
	// SaveRequested (payload URI) -> TargetResolved (source URI instance) ->
	// Saved (target URI returned by saveAs). The active-editor command is
	// only used when the request carries no URI at all.
	await Register(
		SkyEvent.WorkspaceSaveAs,

		async ({ RequestIdentifier, Payload }: any) => {
			const URIArg = ExtractSaveURIArg(Payload);

			let Resolved: unknown = URIArg ?? null;

			try {
				const Services: any = (globalThis as any).__CEL_SERVICES__;

				const TextFileService =
					Services?.TextFileService ??
					Services?.textFileService ??
					Services?.TextFile;

				const Resource = ResolveSaveResource(
					URIArg,

					Services?.URI ?? (globalThis as any).__cel_URI,
				);

				if (
					Resource !== undefined &&
					typeof TextFileService?.saveAs === "function"
				) {
					// TargetResolved -> Saved: pass the source resource; the
					// service returns the target URI, or `undefined` when the
					// save dialog is cancelled.
					const Saved = await TextFileService.saveAs(Resource);

					if (Saved !== undefined && Saved !== null) {
						Resolved =
							typeof Saved?.toString === "function"
								? Saved.toString()
								: String(Saved);
					}
				} else if (!URIArg) {
					const Wb = GetWorkbench();

					if (Wb) {
						await Wb.commands.executeCommand(
							"workbench.action.files.saveAs",
						);
					}
				}
			} catch {
				/* best-effort */
			}

			if (RequestIdentifier) {
				void ResolveUIRequest(RequestIdentifier, Resolved);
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

			if ((globalThis as any).__LAND_EXTHOST_NATIVE_RPC__ === true) {
				void ResolveUIRequest(RequestIdentifier, true);

				return;
			}

			try {
				// Normalize WorkspaceEdit to an ordered list of contiguous text
				// batches and file operations. Handles multiple wire shapes:
				//  1. { edits: [{resource|uri, edits|textEdits}] } - standard
				//  2. Raw array of entries
				//  3. { _edits: [{_type, uri, textEdit}] } - extHostTypes.WorkspaceEdit internal
				type TextEntry = { resource: unknown; edits: unknown[] };

				type WorkspaceOperation =
					| { kind: "text"; entries: TextEntry[] }
					| { kind: "file"; op: any };

				const Operations: WorkspaceOperation[] = [];

				/** Appends one text edit to the current contiguous text batch. */
				const PushTextEdit = (
					Resource: unknown,

					Edit: unknown,
				): void => {
					const Last =
						Operations.length > 0
							? Operations[Operations.length - 1]
							: undefined;

					const Batch =
						Last?.kind === "text"
							? Last.entries
							: (() => {
									const Created: TextEntry[] = [];

									Operations.push({
										entries: Created,
										kind: "text",
									});

									return Created;
								})();

					const KeyOf = (Value: unknown): string =>
						typeof Value === "string"
							? Value
							: JSON.stringify(Value);

					const Key = KeyOf(Resource);

					const Existing = Batch.find(
						(Each) => KeyOf(Each.resource) === Key,
					);

					if (Existing) {
						Existing.edits.push(Edit);
					} else {
						Batch.push({ edits: [Edit], resource: Resource });
					}
				};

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
						if (Number(E._type) === 2) {
							// Text edit: normalize TextEdit from extHostTypes format
							const URI = NormalizeURI(E.uri);

							const RawEdit = E.edit ?? E.textEdit;

							if (URI && RawEdit) {
								// TextEdit has _range ({_start:{_line,_character},_end:{...}}) and _newText
								const RawRange =
									RawEdit._range ?? RawEdit.range;

								const NewText =
									RawEdit._newText ??
									RawEdit.newText ??
									RawEdit.newText ??
									"";

								PushTextEdit(URI, {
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
								});
							}
						}

						if (Number(E._type) === 1) {
							// File operation (rename/create/delete); applied in
							// ext-host order relative to the surrounding text edits.
							Operations.push({ kind: "file", op: E });
						}
					} else {
						const Resource = E.resource ?? E.uri;

						const Edits = Array.isArray(E.edits)
							? E.edits
							: Array.isArray(E.textEdits)
								? E.textEdits
								: [];

						if (Resource && Edits.length > 0) {
							const Last =
								Operations.length > 0
									? Operations[Operations.length - 1]
									: undefined;

							(Last?.kind === "text"
								? Last.entries
								: (() => {
										const Created: TextEntry[] = [];

										Operations.push({
											entries: Created,
											kind: "text",
										});

										return Created;
									})()
							).push({
								edits: Edits,
								resource: NormalizeURI(Resource),
							});
						}
					}
				}

				// Legacy `fileEdits` list has no interleaved text edits; append it
				// after the `_edits`/`edits` stream.
				if (Array.isArray(Payload?.fileEdits)) {
					for (const FileOp of Payload.fileEdits) {
						if (FileOp) {
							Operations.push({ kind: "file", op: FileOp });
						}
					}
				}

				/** Applies one workbench file operation; returns false on invoke failure. */
				const ApplyFileOp = async (FileOp: any): Promise<boolean> => {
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
								});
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
								});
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
								});
							}
						}

						return true;
					} catch {
						return false;
					}
				};

				let AppliedAll = true;

				for (const Operation of Operations) {
					if (Operation.kind === "text") {
						if (
							!(await ApplyEntriesToModels(Operation.entries))
								.Applied
						)
							AppliedAll = false;
					} else if (!(await ApplyFileOp(Operation.op))) {
						AppliedAll = false;
					}
				}

				void ResolveUIRequest(RequestIdentifier, AppliedAll);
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
		const RequestIdentifier =
			typeof RawPayload?.RequestIdentifier === "string"
				? RawPayload.RequestIdentifier
				: undefined;

		const Payload = RawPayload?.Payload ?? RawPayload;

		const URIValue = Array.isArray(Payload)
			? (Payload[0]?.uri ?? Payload[0] ?? null)
			: typeof Payload === "string"
				? Payload
				: (Payload?.uri ?? null);

		const Options = Array.isArray(Payload)
			? Payload[1] && typeof Payload[1] === "object"
				? Payload[1]
				: {}
			: Payload && typeof Payload === "object"
				? Payload
				: {};

		const Nested =
			Options?.options && typeof Options.options === "object"
				? Options.options
				: {};

		const Position =
			typeof Options.position === "number"
				? Options.position
				: typeof Nested.position === "number"
					? Nested.position
					: undefined;

		const ViewColumn =
			typeof Options.viewColumn === "number"
				? Options.viewColumn
				: typeof Nested.viewColumn === "number"
					? Nested.viewColumn
					: Position !== undefined
						? Position >= 0
							? Position + 1
							: Position === -2
								? -2
								: null
						: null;

		const PreserveFocus =
			Options.preserveFocus === true || Nested.preserveFocus === true;

		const Pinned =
			typeof Options.pinned === "boolean"
				? Options.pinned
				: typeof Nested.pinned === "boolean"
					? Nested.pinned
					: typeof Options.preview === "boolean"
						? !Options.preview
						: typeof Nested.preview === "boolean"
							? !Nested.preview
							: undefined;

		const Selection = Options.selection ?? Nested.selection;

		let Resolved = false;

		const Resolve = (Result: unknown): void => {
			if (Resolved) return;

			Resolved = true;

			if (RequestIdentifier) {
				void ResolveUIRequest(RequestIdentifier, Result);
			}
		};

		// Recomputes the workbench tab id `<groupId>~<editorId>-<typeId>-<uri>`
		// (the id `FlushTabsNow` sends) for the opened document, if the
		// workbench exposes its editor groups. `Protocol/Relay` maps the URI to
		// the ext-host editor id that `ExtHostDocumentsAndEditors` knows.
		const ComputeEditorID = (): string | undefined => {
			const Services: any = (globalThis as any).__CEL_SERVICES__;

			const Groups: any[] = Array.isArray(Services?.EditorGroups?.groups)
				? Services.EditorGroups.groups
				: [];

			let Wanted = OpenDocumentUriText(URIValue);

			try {
				const Built = BuildOpenArg(OpenDocumentTarget(URIValue));

				const BuiltText =
					typeof Built?.toString === "function"
						? Built.toString()
						: "";

				if (BuiltText && BuiltText !== "[object Object]") {
					Wanted = BuiltText;
				}
			} catch {
				/* keep the plain text form */
			}

			for (let GroupIndex = 0; GroupIndex < Groups.length; GroupIndex++) {
				const Group = Groups[GroupIndex];

				const Editors: any[] = Array.isArray(Group?.editors)
					? Group.editors
					: [];

				for (const Editor of Editors) {
					let EditorURI = "";

					try {
						EditorURI =
							Editor?.resource?.toString?.() ??
							Editor?.editorInput?.resource?.toString?.() ??
							"";
					} catch {
						EditorURI = "";
					}

					if (Wanted && EditorURI !== Wanted) continue;

					return `${Group?.id ?? GroupIndex}~${
						typeof Editor?.editorId === "string"
							? Editor.editorId
							: ""
					}-${typeof Editor?.typeId === "string" ? Editor.typeId : ""}-${EditorURI || Wanted}`;
				}
			}

			return undefined;
		};

		try {
			if (URIValue === null || URIValue === undefined) {
				Resolve(null);

				return;
			}

			const URIString = OpenDocumentUriText(URIValue);

			if (!URIString) {
				Resolve(null);

				return;
			}

			if (EditorOpenExternalSchemes.has(OpenDocumentScheme(URIString))) {
				Resolve(
					(await OpenExternalUri(URIString))
						? { uri: URIString, viewColumn: ViewColumn }
						: null,
				);

				return;
			}

			const Wb = GetWorkbench();

			if (!Wb) {
				Resolve(null);

				return;
			}

			// `vscode.open` is only the renderer-side partial command (it
			// forwards the URI and drops the second argument), so call the
			// underlying `_workbench.open` with the converted
			// `[EditorGroupColumn, TextEditorOpenOptions]` pair that the
			// extension-host `vscode.open` API command would pass.
			const Position =
				ViewColumn === null
					? -1
					: ViewColumn >= 1
						? ViewColumn - 1
						: ViewColumn;

			const OpenOptions: Record<string, unknown> = {
				preserveFocus: PreserveFocus,
			};

			if (Selection !== undefined && Selection !== null) {
				OpenOptions["selection"] = Selection;
			}

			if (typeof Pinned === "boolean") OpenOptions["pinned"] = Pinned;

			const Target = BuildOpenArg(OpenDocumentTarget(URIValue));

			try {
				await Wb.commands.executeCommand("_workbench.open", Target, [
					Position,

					OpenOptions,
				]);
			} catch {
				// Older workbenches without `_workbench.open`: fall back to the
				// partial `vscode.open` command (URI only).
				await Wb.commands.executeCommand(
					"vscode.open",

					Target,

					ViewColumn === null ? undefined : ViewColumn,
				);
			}

			Resolve({
				editorId: ComputeEditorID(),
				preserveFocus: PreserveFocus,
				uri: URIValue,
				viewColumn: ViewColumn,
			});
		} catch (Error) {
			ToMountain(
				"sky-bridge",

				"[SkyBridge] showTextDocument failed",

				Error,
			);

			Resolve(null);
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
		if ((globalThis as any).__LAND_EXTHOST_NATIVE_RPC__ === true) return;

		if (!Array.isArray(edits) || !edits.length) return;

		await ApplyEntriesToModels(edits);
	});

	// `InstallSkyBridge` can run before `__CEL_SERVICES__` is published, and
	// `sky:replay-events` emits retained output channels at that moment.
	// Keep the service-side work (channel registration, append/replace/show)
	// until `IOutputService` exists; the in-memory buffer is updated
	// immediately as before.
	const OutputReady = (): boolean =>
		!!(globalThis as any).__CEL_SERVICES__?.Output;

	const PendingOutputApplies: Array<() => void> = [];

	const FlushPendingOutput = (): void => {
		if (!OutputReady()) return;

		const Pending = PendingOutputApplies.splice(
			0,

			PendingOutputApplies.length,
		);

		for (const Apply of Pending) {
			try {
				Apply();
			} catch {
				/* one rejected payload must not drop the rest */
			}
		}
	};

	let OutputFlushTimer: any = undefined;

	let OutputFlushAttempts = 0;

	const EnsureOutputFlushTimer = (): void => {
		if (OutputFlushTimer !== undefined) return;

		OutputFlushAttempts = 0;

		OutputFlushTimer = setInterval(() => {
			OutputFlushAttempts += 1;

			FlushPendingOutput();

			if (
				PendingOutputApplies.length === 0 ||
				OutputFlushAttempts > 400
			) {
				clearInterval(OutputFlushTimer);

				OutputFlushTimer = undefined;
			}
		}, 50);
	};

	if (
		typeof window !== "undefined" &&
		typeof window.addEventListener === "function"
	) {
		window.addEventListener("cel:services-ready", FlushPendingOutput);

		window.addEventListener("cel:workbench-ready", FlushPendingOutput);
	}

	const WhenOutputReady = (Apply: () => void): void => {
		if (OutputReady()) {
			Apply();

			return;
		}

		PendingOutputApplies.push(Apply);

		EnsureOutputFlushTimer();
	};

	await Register(SkyEvent.OutputCreate, (Payload: any) => {
		// Producers send either `{id, name}` (Mountain `output:create` arm)
		// or `{handle, name}` (Cocoon `outputChannel.create`). Normalise so
		// the channel registry keys match what `sky://output/append` looks
		// up below.
		const ID = String(
			Payload?.id ??
				Payload?.channel ??
				Payload?.handle ??
				Payload?.name ??
				"",
		);

		const Name = String(Payload?.name ?? Payload?.label ?? ID);

		if (!ID) return;

		GetOrCreateChannel(ID, Name);

		WhenOutputReady(() => GetOrCreateChannel(ID, Name));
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

		GetOrCreateChannel(Channel).push(Text);

		WhenOutputReady(() => {
			try {
				(
					(globalThis as any).__CEL_SERVICES__ satisfies any
				)?.Output?.getChannel?.(Channel)?.append?.(Text);
			} catch {
				/* swallow - never throw out of an append; the in-memory
				   snapshot above keeps the bridge consistent */
			}
		});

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

		WhenOutputReady(() => {
			try {
				(
					(globalThis as any).__CEL_SERVICES__ satisfies any
				)?.Output?.getChannel?.(Channel)?.clear?.();
			} catch {
				/* swallow */
			}
		});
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

		WhenOutputReady(() => {
			try {
				(
					(globalThis as any).__CEL_SERVICES__ satisfies any
				)?.Output?.getChannel?.(Channel)?.replace?.(Text);
			} catch {
				/* swallow */
			}
		});
	});

	const ShowOutput = (Payload: any): void => {
		if (Payload?.visible === false) return;

		const Channel = String(
			Payload?.channel ?? Payload?.id ?? Payload?.handle ?? "",
		);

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

					Payload?.preserveFocus === true,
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
	};

	await Register(SkyEvent.OutputShow, (Payload: any) => {
		if (Payload?.visible === false) return;

		WhenOutputReady(() => ShowOutput(Payload));
	});

	await Register(SkyEvent.OutputDispose, (Payload: any) => {
		const Channel = String(
			Payload?.channel ?? Payload?.name ?? Payload?.handle ?? "",
		);

		if (!Channel) return;

		OutputChannels.delete(Channel);

		WhenOutputReady(() => {
			try {
				(
					(globalThis as any).__CEL_SERVICES__ satisfies any
				)?.Output?.getChannel?.(Channel)?.dispose?.();
			} catch {
				/* swallow - channel may already be disposed */
			}
		});
	});

	// `outputChannel.hide()` -> Mountain `output:hide` -> `sky://output/hide`.
	// Upstream `MainThreadOutputService.$close` closes the Output view when
	// the hidden channel is the active one; mirror that against the exposed
	// `IOutputService` and `IViewsService`. The DOM relay stays as the
	// observable fallback when either service is unavailable.
	await Register(SkyEvent.OutputHide, (Payload: any) => {
		const Channel = String(
			Payload?.channel ?? Payload?.name ?? Payload?.handle ?? "",
		);

		try {
			const Services: any = (globalThis as any).__CEL_SERVICES__;

			const ActiveID = String(
				Services?.Output?.getActiveChannel?.()?.id ?? "",
			);

			const ViewID = "workbench.panel.output";

			if (
				Channel &&
				ActiveID === Channel &&
				Services?.Views?.isViewVisible?.(ViewID) === true &&
				typeof Services?.Views?.closeView === "function"
			) {
				Services.Views.closeView(ViewID);
			}
		} catch {
			/* swallow - fall through to the DOM relay */
		}

		Relay("cel:output:hide", Payload);
	});
};
