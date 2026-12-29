/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput.ts: bridges editor, workspace, window and output channels to workbench commands and output channels.
 *
 * @module Bridge/InstallEditorAndOutput
 *
 * ## Contract
 *
 * - Registers handlers for `WindowCloseRequested`, `EditorOpenDocument`, `EditorSaveAll`, `WorkspaceSave`, `WorkspaceSaveAll`, `WorkspaceSaveAs`, `WorkSpaceApplyEdit`, `WindowShowTextDocument`, `EditorDiff`, `EditorApplyEdits`, and the `OutputCreate`/`OutputAppend`/`OutputClear`/`OutputReplace`/`OutputShow`/`OutputHide`/`OutputDispose` channels.
 * - `WindowCloseRequested` tries `workbench.action.closeActiveEditor` when a workbench exists and the active editor count is not `0`, otherwise invokes `nativeHost:closeWindow`.
 * - Round-trip channels carrying `RequestIdentifier` answer non-duplicate requests through `ResolveUIRequest` with the real result: `WorkspaceSave` resolves the URI returned by `ITextFileService.save(URI)` (as a string) or `URIArg ?? null`, `WorkspaceSaveAll` resolves `true`, `WorkspaceSaveAs` resolves the target URI returned by `ITextFileService.saveAs(source)` (as a string) or `URIArg ?? null`, `WorkSpaceApplyEdit` resolves `true`/`false`, `WindowShowTextDocument` resolves `{ editorId, uri, viewColumn, preserveFocus }` or `null`, and `EditorDiff` resolves `{ viewColumn }` or `null`. Under the generated `SkyEditorAndOutputAdapter.NativeExtensionHostOwns()` guard a stamped `extHost` frame is a duplicate of the stock renderer's raw frame and is dropped without fabricating a result (`StockEffect.ShouldYieldToStockRenderer`): the stock renderer owns the real result and settles the request. Stamped `wind`/`mountain`/`test`/`native` and unstamped legacy frames execute here.
 * - `EditorOpenDocument` is wrapper-aware: it accepts Mountain's round-trip `{ RequestIdentifier, Payload }` envelope with `Payload = { uri, viewColumn }` (or `[uri, viewColumn]`) and the bare `{ uri, viewColumn }` object emitted by deep-link/workspace paths, and calls `ResolveUIRequest` exactly once when a `RequestIdentifier` is present, except for a stamped `extHost` duplicate or the legacy bare `preserveFocus` shape under the generated native-RPC guard (dropped without settling; the stock renderer owns the real open result). It routes external schemes (`http`, `https`, `mailto`, `ftp`, `tel`, `callto`, `ssh`, `slack`, `teams`, `zoommtg`, `x-github-client`, `github-windows`, `vsls`, ...) through Mountain's `nativeHost:openExternal` and returns `true`/`false`, and routes `file`, `untitled` and other schemes through the renderer's `_workbench.open` with `BuildOpenArg(OpenDocumentTarget(uri))` (lifting `scheme:path` strings such as `untitled:Untitled-1` into URI components) and `[EditorGroupColumn, { preserveFocus: false }]` (1-based `viewColumn` converted to the 0-based column, active when absent), falling back to the partial `vscode.open` command when `_workbench.open` is unavailable; it resolves `true` after dispatching (or `false` when no URI/workbench exists). State machine: `OpenRequested` -> `Routed(External|Editor)` -> `Opened`/`Resolved`; a non-duplicate round-trip request can never be left pending by this handler.
 * - `WindowShowTextDocument` accepts `{ RequestIdentifier, Payload }` with `Payload` either `{ uri, viewColumn, preserveFocus, selection, pinned, position, options }` or `[uri, options]` (the ext-host `TextDocumentShowOptions` shape), opens external schemes through `OpenExternalURI`, and otherwise calls the renderer's `_workbench.open` with `BuildOpenArg(OpenDocumentTarget(uri))` and `[EditorGroupColumn, options]` (0-based position from the 1-based `viewColumn`, `-2` = `Beside`, active when absent; `preserveFocus`, `pinned` and `selection` forwarded), falling back to the partial `vscode.open` command when `_workbench.open` is unavailable. It resolves `{ editorId, uri, viewColumn, preserveFocus }` after the command, where `editorId` is the workbench tab id `<groupId>~<editorId>-<typeId>-<uri>` when computable (`Protocol/Relay` maps the URI to the ext-host editor id), or `null` on failure/no URI. State machine: `OpenRequested` -> `EditorShown` -> `EditorIDReturned`.
 * - `WorkspaceSave` accepts a URI payload (a string, `{ uri }`/`{ external }`, a URIComponents object or a URI instance) and a notebook save payload `{ uri, bytes, versionId, viewType }` from Mountain's `MainThreadNotebooks` (`trySaveNotebook` serializes through `ExtHostNotebook$notebookToData`): when `bytes` is a base64 string it decodes them and writes through `IFileService.writeFile(URI.revive(uri), VSBuffer.wrap(bytes))`; otherwise it saves the requested resource through `ITextFileService.save(URI)` looked up as `TextFileService`, `textFileService` or `TextFile`. State machine: `SaveRequested` (payload URI) -> `TargetResolved` (workbench `URI`) -> `Saved` (`ITextFileService.save(URI)` result); the active-editor `workbench.action.files.save` fallback runs only when the payload carries no URI.
 * - `ApplyEntriesToModels(Entries) -> { Bulk, Applied }` normalizes grouped (`{ resource|uri, edits|textEdits }`), flat upstream (`{ resource, textEdit, versionId, metadata }` / `{ oldResource, newResource, options, metadata }`) and extHostTypes (`_type: 2`/`_type: 1`) entries into the flat upstream `ResourceTextEdit` / `ResourceFileEdit` shapes that `IBulkEditService.apply` accepts (preserving `versionId` and `metadata`, and file-operation `overwrite`/`ignoreIf*`/`recursive`/`copy`/`folder`/`skipTrashBin`/`maxSize` options), converting 0-based VS Code ranges (`_start._line`/`_start._character`) to 1-based Monaco ranges and expanding one grouped entry into one flat edit per text edit. Each incoming resource is hydrated through `__CEL_SERVICES__.URI` and resolved to the actual open model URI (exact string match first, then a canonical comparison that decodes the path and folds Windows drive-letter case) so the workbench's `toString()`-keyed model lookup hits; the fallback direct Monaco path uses the same resolved model and applies `Model.applyEdits`. `Applied` is `true` only when `BulkEdit.apply` reported `isApplied` (or resolved without a false result) or every fallback text entry applied to a model; a rejected `BulkEdit.apply`, a missing model, a version mismatch or an `isApplied: false` result yields `false`.
 * - `WorkSpaceApplyEdit` resolves `true` when every text edit was applied (or there were no text edits) and every workbench file operation succeeded, and `false` when a text edit or file operation failed; a malformed file-op entry with no URI is skipped. It applies through `ApplyEntriesToModels` for Mountain/Wind-origin and legacy unstamped frames, including native extension-host RPC; a stamped `extHost` duplicate of the stock `MainThreadBulkEdits` apply is dropped without resolving, so it is neither applied twice nor acknowledged with a fabricated success.
 * - `OutputCreate`, `OutputAppend`, `OutputReplace`, `OutputClear`, `OutputShow`, `OutputHide` and `OutputDispose` decode their payloads through the generated `OutputCreate`/`OutputAppend`/`OutputReplace`/`OutputClear`/`OutputShow`/`OutputHide`/`OutputDispose` DTO codecs from `@codeeditorland/common/Generated/Contract/CrossLanguage.js` (`Element/Common/TypeScript/Generated/Contract/CrossLanguage.ts`; canonical `{ channel, value }` and generated aliases for `text`/`name`/`handle`/`label`/`id`); the generated `OutputShowDTO` carries optional `preserveFocus`/`visible`. `OutputAppend` appends to the in-memory `OutputChannels` map and forwards to `__CEL_SERVICES__.Output.getChannel(channel).append(text)`; `OutputReplace` and `OutputClear` update the map and call `replace`/`clear` when available; `OutputShow` prefers `Output.showChannel(channel, preserveFocus)` and falls back to `workbench.action.output.show`.
 * - `OutputHide` resolves the channel through the generated `OutputHideDTOCodec`; when it is the active output channel and the Output view is visible, it closes the view through `IViewsService.closeView("workbench.panel.output")` (the same effect as upstream `MainThreadOutputService.$close`), then relays `cel:output:hide`.
 * - `OutputHide` intentionally does not call a channel-hide API: upstream `MainThreadOutputService.$close` only closes the Output view when the hidden channel is active and visible, and `IOutputService` exposes no `hideChannel`; the channel and its buffer stay alive for a later reveal.
 *
 * ## Limits
 *
 * - `WorkSpaceApplyEdit` accepts grouped entries, flat upstream text/file edits, legacy typed file ops (`type = "create"|"rename"|"move"|"copy"|"delete"`) and extHostTypes `_type = 2`/`_type = 1` entries, preserving `versionId`/`metadata` on text batches. File operations are awaited one by one: create/rename/delete are sent to `Channel.FileWriteFile`/`Channel.FileRename`/`Channel.FileDelete` (a rejected invoke marks the edit failed and the resolve becomes `false`; a file op whose URI field is missing is skipped without marking failure), and copy (no Mountain copy channel) routes through `ApplyEntriesToModels` as a `ResourceFileEdit` to `IBulkEditService.apply`. Text edits and file operations from `_edits` are applied in ext-host order as contiguous text batches separated by file operations, so a `WorkspaceEdit` that mixes `IBulkEditService.apply` text edits with create/rename/delete operations applies both and resolves `true` only when every text batch and file operation succeeded; legacy `fileEdits` are appended after the `_edits` stream. `EditorApplyEdits` awaits `ApplyEntriesToModels` for Mountain/Wind-origin and legacy unstamped frames, including native extension-host RPC, and accepts both grouped `{ edits: [...] }` entries and Mountain's `{ uri, edits: [rawTextEdit] }` shape; a stamped `extHost` duplicate of the stock `$tryApplyEdits` mutation is dropped so the same entries are not applied twice.
 * - `WorkspaceSaveAs` resolves the requested payload URI into the workbench `URI` and calls `ITextFileService.saveAs(source)` (the compiled `saveAs(source, target?, options?)` shape) when the service and `URI` are present; it never falls back to `workbench.action.files.saveAs` when a URI was requested, because that command acts on the active editor and ignores the requested URI. State machine: `SaveRequested` (payload URI) -> `TargetResolved` (source workbench `URI`) -> `Saved` (target URI returned by `saveAs`); the active-editor fallback runs only when the payload carries no URI. When `saveAs` returns `undefined` (cancelled) or the service is unavailable, the resolve carries `URIArg` and no other file is saved. `WorkspaceSave`, `WorkspaceSaveAll` and `WorkspaceSaveAs` drop a stamped `extHost` duplicate under the generated native-RPC guard without saving or resolving a second time.
 * - `OutputDispose` removes the in-memory map entry and disposes the live `IOutputService` channel when the exposed channel object has `dispose()`.
 * - `OutputHide` does not dispose or clear the channel; its content stays in the in-memory map and the live channel. When `IOutputService`/`IViewsService` are not exposed it only relays `cel:output:hide`; when the view is already closed or another channel is active it leaves the view alone and only relays the event.
 * - Handler errors are logged through `RecordDiagnostic` and swallowed; output service calls are wrapped in `try`/`catch`.
 * - `EditorOpenDocument` resolves after dispatching `_workbench.open` (or its `vscode.open` fallback), so a workbench command failure is not reflected in the resolved value; the external route awaits `nativeHost:openExternal` and resolves `false` on rejection.
 */
import { CelServiceKey, ReadCelService } from "./Services.Registry.js";

import DecodeBase64 from "@codeeditorland/common/Target/Function/DecodeBase64.js";

import { RecordEffect } from "@codeeditorland/common/Target/Function/EffectLedger.js";

import { IsExternalOpenScheme } from "@codeeditorland/common/Generated/URISchemeRegistry.js";

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import {
	OutputAppendDTOCodec,
	OutputClearDTOCodec,
	OutputCreateDTOCodec,
	OutputDisposeDTOCodec,
	OutputHideDTOCodec,
	OutputReplaceDTOCodec,
	OutputShowDTOCodec,
	type OutputShowDTO,
} from "@codeeditorland/common/Generated/Contract/CrossLanguage.js";

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { SkyEditorAndOutputAdapter } from "../../../Generated/Bridge/SkyBridgeAdapters.js";

import { Relay } from "./Relay.js";

import { CreateServiceGate } from "./ServiceReadiness.js";

import { ShouldYieldToStockRenderer } from "./StockEffect.js";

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

	/**
	 * Stock renderer `MainThreadTextEditors` / `MainThreadNotebooks` already
	 * receives the raw ext-host editor-open frames when native RPC is active.
	 * Ext-host round trips arrive wrapped as `{ RequestIdentifier, Payload }`;
	 * the bare `sky://editor/openDocument` ext-host emitters carry an explicit
	 * `preserveFocus` field, while Wind/deep-link emitters send either a
	 * wrapped request or only `{ uri, viewColumn }`. Yield the actual open to
	 * stock for those ext-host shapes and settle the duplicate round trip with
	 * a neutral stub. The decision is the generated
	 * `SkyEditorAndOutputAdapter.NativeExtensionHostOwns()` policy consequence.
	 */

	/**
	 * Stock renderer `MainThreadBulkEdits` already applies the raw
	 * `$tryApplyWorkspaceEdit` / `$tryApplyWorkspaceEditSequence` frames under
	 * native RPC. Every producer of `sky://workspace/applyEdit` is the
	 * ext-host Relay/Mountain round trip, so Sky acknowledges that duplicate
	 * request without applying the edit a second time. The decision is the
	 * generated `SkyEditorAndOutputAdapter.NativeExtensionHostOwns()` policy
	 * consequence.
	 */

	/**
	 * Stock renderer `MainThreadTextEditors` already applies the raw
	 * `$tryApplyEdits` mutations under native RPC. `sky://editor/applyEdits`
	 * is its fire-and-forget sibling and would otherwise apply the same
	 * entries to the same models through `ApplyEntriesToModels`. The decision is
	 * the generated `SkyEditorAndOutputAdapter.NativeExtensionHostOwns()`
	 * policy consequence.
	 */

	/** Swallows rejection from an optional promise-like value. */
	const SwallowCatch = (Promise: { catch?: (h: () => void) => void }) =>
		Promise?.catch?.(() => undefined);

	// Shared apply path for `sky://workspace/applyEdit` and
	// `sky://editor/applyEdits`: IBulkEditService when exposed, direct
	// Monaco model edits as fallback. Incoming entries may be grouped
	// (`{ resource|uri, edits|textEdits }`), flat upstream
	// (`{ resource, textEdit, versionId, metadata }` /
	// `{ oldResource, newResource, options, metadata }`) or extHostTypes
	// entries (`{ _type: 2, uri, edit }` / `{ _type: 1, from, to }`).
	// Ranges may be VS Code 0-based (`_start._line`) or Monaco 1-based
	// (`startLineNumber`). `IBulkEditService.apply` only accepts flat
	// `ResourceTextEdit` / `ResourceFileEdit` entries, so grouped entries
	// are expanded into that shape and each resource is resolved to the
	// actual open model URI before applying.
	/** Applies edit entries via `BulkEdit.apply` when available, else direct Monaco model edits. */
	const ApplyEntriesToModels = async (
		Entries: any[],
	): Promise<{ Bulk: boolean; Applied: boolean }> => {
		const Services: any = ReadCelService();

		const BulkEdit = Services?.BulkEdit ?? Services?.bulkEditService;

		const ModelService = Services?.Models ?? Services?.ModelService;

		const URI = Services?.URI ?? (globalThis as any).__cel_URI;

		/** Builds a real workbench URI from a URI string, URI instance or serialized URI components. */
		const HydrateEditURI = (Raw: any): any => {
			if (!Raw) return null;

			if (typeof Raw === "string") {
				const Text = Raw.trim();

				if (!Text) return null;

				const IsWindowsPath = /^[a-zA-Z]:[\\/]/.test(Text);

				if (!IsWindowsPath && /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(Text)) {
					if (typeof URI?.parse === "function") {
						try {
							const Parsed = URI.parse(Text);

							if (Parsed) return Parsed;
						} catch {
							/* fall through to URI.file */
						}
					}
				}

				if (typeof URI?.file === "function") {
					try {
						return URI.file(Text);
					} catch {
						/* unparseable path */
					}
				}

				return null;
			}

			if (typeof Raw !== "object") return null;

			if (typeof URI === "function" && Raw instanceof URI) return Raw;

			const SchemeValue = Raw.scheme ?? Raw._scheme;

			const PathValue = Raw.path ?? Raw._path;

			const FileSystemPath =
				typeof Raw.fsPath === "string" ? Raw.fsPath : undefined;

			if (
				typeof SchemeValue !== "string" &&
				typeof PathValue !== "string"
			) {
				if (FileSystemPath) {
					if (typeof URI?.file === "function") {
						try {
							return URI.file(FileSystemPath);
						} catch {
							/* unparseable path */
						}
					}

					return null;
				}

				if (Raw.uri && typeof Raw.uri === "object" && Raw.uri !== Raw) {
					const Inner = HydrateEditURI(Raw.uri);

					if (Inner) return Inner;
				}

				if (
					typeof Raw.toString === "function" &&
					Raw.toString !== Object.prototype.toString
				) {
					const Text = Raw.toString();

					if (
						typeof Text === "string" &&
						Text &&
						Text !== "[object Object]"
					) {
						return HydrateEditURI(Text);
					}
				}

				return null;
			}

			const NormalizedPath =
				typeof PathValue === "string" && PathValue
					? PathValue
					: FileSystemPath
						? FileSystemPath.startsWith("/")
							? FileSystemPath.replace(/\\/g, "/")
							: `/${FileSystemPath.replace(/\\/g, "/")}`
						: "";

			const Components = {
				authority: Raw.authority ?? Raw._authority ?? "",

				fragment: Raw.fragment ?? Raw._fragment ?? "",

				path: NormalizedPath,

				query: Raw.query ?? Raw._query ?? "",

				scheme:
					typeof SchemeValue === "string" && SchemeValue
						? SchemeValue
						: "file",
			};

			try {
				if (typeof URI?.revive === "function") {
					const Revived = URI.revive(Components);

					if (Revived) return Revived;
				}
			} catch {
				/* fall through to URI.from */
			}

			try {
				if (typeof URI?.from === "function") {
					const Built = URI.from(Components);

					if (Built) return Built;
				}
			} catch {
				/* unparseable URI */
			}

			return null;
		};

		/** Canonical comparison key: decoded path, lowercased scheme/authority, Windows drive-letter case folded. */
		const CanonicalizeResourceKey = (Resource: any): string | null => {
			if (!Resource) return null;

			let Candidate = Resource;

			if (typeof Candidate === "string") {
				const Hydrated = HydrateEditURI(Candidate);

				if (Hydrated) {
					Candidate = Hydrated;
				} else {
					const Match =
						/^([a-zA-Z][a-zA-Z0-9+.-]*):(?:\/\/([^/?#]*))?([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/.exec(
							Candidate,
						);

					if (!Match) return null;

					let DecodedPath = Match[3] ?? "";

					try {
						DecodedPath = decodeURIComponent(DecodedPath);
					} catch {
						/* keep the raw path */
					}

					Candidate = {
						authority: Match[2] ?? "",

						fragment: Match[5] ?? "",

						path: DecodedPath,

						query: Match[4] ?? "",

						scheme: Match[1],
					};
				}
			}

			if (!Candidate || typeof Candidate !== "object") return null;

			let Scheme = String(
				Candidate.scheme ?? Candidate._scheme ?? "file",
			);

			let Authority = String(
				Candidate.authority ?? Candidate._authority ?? "",
			);

			let Path = String(Candidate.path ?? Candidate._path ?? "");

			const Query = String(Candidate.query ?? Candidate._query ?? "");

			const Fragment = String(
				Candidate.fragment ?? Candidate._fragment ?? "",
			);

			if (
				!Path &&
				typeof Candidate.fsPath === "string" &&
				Candidate.fsPath
			) {
				Path = Candidate.fsPath.replace(/\\/g, "/");

				if (!Path.startsWith("/")) Path = `/${Path}`;
			}

			Scheme = Scheme.toLowerCase();

			if (Scheme === "file") {
				Authority = Authority.toLowerCase();

				Path = Path.replace(/\\/g, "/");

				if (/^\/[a-zA-Z]%3[aA](\/|$)/.test(Path)) {
					Path = Path.replace(/^(\/[a-zA-Z])%3[aA]/, "$1:");
				}

				if (/^\/[a-zA-Z]:(\/|$)/.test(Path)) Path = Path.toLowerCase();
			}

			return `${Scheme}://${Authority}${Path}?${Query}#${Fragment}`;
		};

		/** Finds the open Monaco model whose URI denotes the same resource. */
		const FindOpenModel = (Hydrated: any, Raw: any): any => {
			let Models: any[] = [];

			if (typeof ModelService?.getModels === "function") {
				try {
					Models = ModelService.getModels() ?? [];
				} catch {
					Models = [];
				}
			}

			if (Models.length === 0) {
				if (Hydrated && typeof ModelService?.getModel === "function") {
					try {
						return ModelService.getModel(Hydrated) ?? null;
					} catch {
						return null;
					}
				}

				return null;
			}

			const ExactTexts = new Set<string>();

			if (typeof Raw === "string") ExactTexts.add(Raw);

			if (Hydrated && typeof Hydrated.toString === "function") {
				try {
					const Text = Hydrated.toString();

					if (Text && Text !== "[object Object]")
						ExactTexts.add(Text);
				} catch {
					/* ignore non-printing URI */
				}
			}

			if (ExactTexts.size > 0) {
				for (const Model of Models) {
					let ModelText = "";

					try {
						ModelText = Model?.uri?.toString?.() ?? "";
					} catch {
						ModelText = "";
					}

					if (ModelText && ExactTexts.has(ModelText)) return Model;
				}
			}

			const WantedKey = CanonicalizeResourceKey(Hydrated ?? Raw);

			if (!WantedKey) return null;

			for (const Model of Models) {
				const ModelKey = CanonicalizeResourceKey(Model?.uri);

				if (ModelKey && ModelKey === WantedKey) return Model;
			}

			return null;
		};

		/** Resolves one incoming resource to the open model URI when possible, else the hydrated URI. */
		const ResolveEditResource = (
			Raw: any,
		): { URI: any; Model: any; Key: string } | null => {
			const Hydrated = HydrateEditURI(Raw);

			const Model = FindOpenModel(Hydrated, Raw);

			if (Model?.uri) {
				return {
					Key:
						CanonicalizeResourceKey(Model.uri) ?? String(Model.uri),

					Model,

					URI: Model.uri,
				};
			}

			const Candidate =
				Hydrated ??
				(Raw &&
				typeof Raw === "object" &&
				typeof (Raw.scheme ?? Raw._scheme ?? Raw.fsPath) === "string"
					? Raw
					: null);

			if (!Candidate) return null;

			const Key = CanonicalizeResourceKey(Candidate);

			if (!Key) return null;

			return { Key, Model: null, URI: Candidate };
		};

		/** Converts a VS Code 0-based or Monaco 1-based range into an upstream 1-based IRange. */
		const NormalizeTextEditRange = (Edit: any): any => {
			const Range = Edit?.range ?? Edit?._range;

			if (!Range || typeof Range !== "object") {
				return {
					endColumn: 1,

					endLineNumber: 1,

					startColumn: 1,

					startLineNumber: 1,
				};
			}

			if (
				typeof Range.startLineNumber === "number" ||
				typeof Range.endLineNumber === "number"
			) {
				return {
					endColumn:
						typeof Range.endColumn === "number"
							? Range.endColumn
							: 1,

					endLineNumber:
						typeof Range.endLineNumber === "number"
							? Range.endLineNumber
							: 1,

					startColumn:
						typeof Range.startColumn === "number"
							? Range.startColumn
							: 1,

					startLineNumber:
						typeof Range.startLineNumber === "number"
							? Range.startLineNumber
							: 1,
				};
			}

			const Start = Range._start ?? Range.start ?? {};

			const End = Range._end ?? Range.end ?? {};

			const StartLine =
				typeof Start._line === "number"
					? Start._line
					: typeof Start.line === "number"
						? Start.line
						: 0;

			const StartCharacter =
				typeof Start._character === "number"
					? Start._character
					: typeof Start.character === "number"
						? Start.character
						: 0;

			const EndLine =
				typeof End._line === "number"
					? End._line
					: typeof End.line === "number"
						? End.line
						: 0;

			const EndCharacter =
				typeof End._character === "number"
					? End._character
					: typeof End.character === "number"
						? End.character
						: 0;

			return {
				endColumn: EndCharacter + 1,

				endLineNumber: EndLine + 1,

				startColumn: StartCharacter + 1,

				startLineNumber: StartLine + 1,
			};
		};

		/** Reads the replacement text of a text edit across wire spellings. */
		const NormalizeTextEditText = (Edit: any): string => {
			const Value = Edit?.text ?? Edit?.newText ?? Edit?._newText;

			return typeof Value === "string" ? Value : "";
		};

		/** Converts one text edit into the upstream `TextEdit` shape. */
		const BuildTextEdit = (Edit: any): any => {
			const TextEdit: any = {
				range: NormalizeTextEditRange(Edit),

				text: NormalizeTextEditText(Edit),
			};

			if (Edit?.insertAsSnippet === true) TextEdit.insertAsSnippet = true;

			if (Edit?.keepWhitespace === true) TextEdit.keepWhitespace = true;

			if (typeof Edit?.eol === "number") TextEdit.eol = Edit.eol;

			return TextEdit;
		};

		/** Keeps the upstream `WorkspaceFileEditOptions` keys from an incoming options object. */
		const NormalizeFileOptions = (Raw: any): Record<string, unknown> => {
			const Options: Record<string, unknown> = {};

			if (!Raw || typeof Raw !== "object") return Options;

			for (const Key of [
				"overwrite",

				"ignoreIfNotExists",

				"ignoreIfExists",

				"recursive",

				"copy",

				"folder",

				"skipTrashBin",

				"maxSize",
			]) {
				if (Raw[Key] !== undefined) Options[Key] = Raw[Key];
			}

			return Options;
		};

		/** Whether an entry denotes a file operation rather than text edits. */
		const IsFileEditEntry = (Entry: any): boolean => {
			if (
				Entry.oldResource !== undefined ||
				Entry.newResource !== undefined
			)
				return true;

			if (Entry._type !== undefined && Number(Entry._type) === 1)
				return true;

			return (
				typeof Entry.type === "string" &&
				["create", "rename", "move", "copy", "delete"].includes(
					Entry.type,
				)
			);
		};

		/** Converts a file edit entry into the flat upstream `ResourceFileEdit` shape. */
		const BuildResourceFileEdit = (Entry: any): any | null => {
			const Options = NormalizeFileOptions(Entry.options);

			const DeclaredType =
				typeof Entry.type === "string" ? Entry.type : "";

			let OldRaw: any;

			let NewRaw: any;

			if (
				Entry.oldResource !== undefined ||
				Entry.newResource !== undefined
			) {
				OldRaw = Entry.oldResource;

				NewRaw = Entry.newResource;
			} else if (Entry._type !== undefined && Number(Entry._type) === 1) {
				OldRaw = Entry.from ?? Entry.oldResource;

				NewRaw = Entry.to ?? Entry.newResource;
			} else {
				const TargetsSource =
					DeclaredType === "delete" ||
					DeclaredType === "rename" ||
					DeclaredType === "move" ||
					DeclaredType === "copy";

				OldRaw =
					Entry.oldUri ??
					Entry.from ??
					(TargetsSource ? Entry.uri : undefined);

				NewRaw =
					Entry.newUri ??
					Entry.to ??
					(DeclaredType === "create" || DeclaredType === "copy"
						? Entry.uri
						: undefined);
			}

			if (DeclaredType === "copy") Options["copy"] = true;

			const OldResolved =
				OldRaw !== undefined && OldRaw !== null
					? ResolveEditResource(OldRaw)
					: null;

			const NewResolved =
				NewRaw !== undefined && NewRaw !== null
					? ResolveEditResource(NewRaw)
					: null;

			const FlatEdit: any = { options: Options };

			if (OldResolved?.URI) FlatEdit.oldResource = OldResolved.URI;

			if (NewResolved?.URI) FlatEdit.newResource = NewResolved.URI;

			if (!FlatEdit.oldResource && !FlatEdit.newResource) return null;

			if (Entry.metadata !== undefined)
				FlatEdit.metadata = Entry.metadata;

			return FlatEdit;
		};

		const FlatEdits: any[] = [];

		const TextEntries: {
			Edits: any[];

			Metadata: any;

			RawResource: any;

			Resolved: { URI: any; Model: any; Key: string } | null;

			VersionID: number | undefined;
		}[] = [];

		for (const Entry of Array.isArray(Entries) ? Entries : []) {
			if (!Entry || typeof Entry !== "object") continue;

			if (IsFileEditEntry(Entry)) {
				const FileEdit = BuildResourceFileEdit(Entry);

				if (FileEdit) FlatEdits.push(FileEdit);

				continue;
			}

			const RawResource = Entry.resource ?? Entry.uri;

			const GroupEdits: any[] = Array.isArray(Entry.edits)
				? Entry.edits
				: Array.isArray(Entry.textEdits)
					? Entry.textEdits
					: Entry.textEdit && typeof Entry.textEdit === "object"
						? [Entry.textEdit]
						: Entry._type !== undefined &&
							  Number(Entry._type) === 2 &&
							  (Entry.edit ?? Entry.textEdit)
							? [Entry.edit ?? Entry.textEdit]
							: [];

			if (!RawResource || GroupEdits.length === 0) continue;

			const Resolved = ResolveEditResource(RawResource);

			const VersionID =
				typeof Entry.versionId === "number"
					? Entry.versionId
					: undefined;

			const Metadata = Entry.metadata;

			TextEntries.push({
				Edits: GroupEdits,
				Metadata,
				RawResource,
				Resolved,
				VersionID,
			});

			for (const Edit of GroupEdits) {
				if (!Edit || typeof Edit !== "object") continue;

				const FlatEdit: any = {
					resource: Resolved?.URI ?? RawResource,

					textEdit: BuildTextEdit(Edit),
				};

				const EditVersionID =
					typeof Edit.versionId === "number"
						? Edit.versionId
						: VersionID;

				if (typeof EditVersionID === "number")
					FlatEdit.versionId = EditVersionID;

				const EditMetadata = Edit.metadata ?? Metadata;

				if (EditMetadata !== undefined)
					FlatEdit.metadata = EditMetadata;

				FlatEdits.push(FlatEdit);
			}
		}

		if (
			BulkEdit &&
			typeof BulkEdit.apply === "function" &&
			FlatEdits.length > 0
		) {
			try {
				const Result = await BulkEdit.apply(FlatEdits);

				const Applied =
					Result &&
					typeof Result === "object" &&
					typeof Result.isApplied === "boolean"
						? Result.isApplied
						: Result === false
							? false
							: true;

				return { Applied, Bulk: true };
			} catch {
				// Fall through to direct model path.
			}
		}

		// Direct model path: match the actual open model (tolerant URI
		// comparison) and apply the edits through Monaco.
		let AppliedAny = false;

		let FailedAny = false;

		for (const Entry of TextEntries) {
			if (!Entry.Edits.length) continue;

			let Model = Entry.Resolved?.Model ?? null;

			if (!Model)
				Model = FindOpenModel(
					Entry.Resolved?.URI ?? null,

					Entry.RawResource,
				);

			if (
				!Model &&
				Entry.Resolved?.URI &&
				typeof ModelService?.getModel === "function"
			) {
				try {
					Model = ModelService.getModel(Entry.Resolved.URI) ?? null;
				} catch {
					Model = null;
				}
			}

			if (!Model || typeof Model.applyEdits !== "function") {
				FailedAny = true;

				continue;
			}

			if (
				typeof Entry.VersionID === "number" &&
				typeof Model.getVersionId === "function" &&
				Model.getVersionId() !== Entry.VersionID
			) {
				FailedAny = true;

				continue;
			}

			const Operations = Entry.Edits.filter(
				(Edit: any) => Edit && typeof Edit === "object",
			).map((Edit: any) => ({
				forceMoveMarkers: true,
				range: NormalizeTextEditRange(Edit),
				text: NormalizeTextEditText(Edit),
			}));

			if (!Operations.length) continue;

			try {
				const Result = Model.applyEdits(Operations);

				if (Result === null) {
					FailedAny = true;

					continue;
				}

				AppliedAny = true;
			} catch {
				FailedAny = true;
			}
		}

		return { Applied: AppliedAny && !FailedAny, Bulk: false };
	};

	await Register(SkyEvent.WindowCloseRequested, async () => {
		const Workbench = GetWorkbench();

		const Services: any = ReadCelService();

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
	// OpenRequested -> Routed(External|Editor) -> Opened/Resolved. The external
	// scheme set is owned by the generated URI-scheme registry.

	/** Renders a URI-shaped value (string, URI components or `{ uri }` wrapper) as text. */
	const OpenDocumentURIText = (Value: any): string => {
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
			const Inner = OpenDocumentURIText(Value.uri);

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
	const OpenExternalURI = async (URI: string): Promise<boolean> => {
		try {
			return (
				(await Invoke("MountainIPCInvoke", {
					method: "nativeHost:openExternal",
					params: [URI],
				})) !== false
			);
		} catch (Error) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				"[SkyBridge] openExternal failed",

				{
					Detail:
						Error instanceof Error ? Error.message : String(Error),
					Source: "InstallEditorAndOutput.ts:1051",
					Tag: "sky-bridge",
				},
			);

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

		// Typed provenance: a stamped ext-host open is the duplicate of the raw
		// `$openDocument` the stock renderer already handled over the native
		// relay. Drop it without fabricating `false`: the stock renderer owns
		// the real open result and settles the round trip. Wind / Mountain
		// frames open here; unstamped legacy frames keep the historical
		// `preserveFocus` shape fallback.
		const LegacyPreserveFocusOpen =
			typeof RawPayload?.RequestIdentifier !== "string" &&
			RawPayload !== null &&
			typeof RawPayload === "object" &&
			!Array.isArray(RawPayload) &&
			Object.prototype.hasOwnProperty.call(
				RawPayload,

				"preserveFocus",
			);

		if (
			ShouldYieldToStockRenderer(
				RawPayload,

				SkyEditorAndOutputAdapter.NativeExtensionHostOwns(),
			) ||
			(SkyEditorAndOutputAdapter.NativeExtensionHostOwns() &&
				LegacyPreserveFocusOpen)
		) {
			return;
		}

		try {
			const URIString = OpenDocumentURIText(URIValue);

			if (!URIString) {
				Resolve(false);

				return;
			}

			if (IsExternalOpenScheme(OpenDocumentScheme(URIString))) {
				// Routed(External): the OS opener owns the URI; no editor tab.
				const Opened = await OpenExternalURI(URIString);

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
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				"[SkyBridge] openDocument failed",

				{
					Detail:
						Error instanceof Error ? Error.message : String(Error),
					Source: "InstallEditorAndOutput.ts:1182",
					Tag: "sky-bridge",
				},
			);

			Resolve(false);
		}
	});

	await Register(SkyEvent.EditorSaveAll, (RawPayload: any) => {
		if (
			ShouldYieldToStockRenderer(
				RawPayload,

				SkyEditorAndOutputAdapter.NativeExtensionHostOwns(),
			)
		) {
			return;
		}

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

		async (RawPayload: any) => {
			const RequestIdentifier =
				typeof RawPayload?.RequestIdentifier === "string"
					? RawPayload.RequestIdentifier
					: undefined;

			const Payload = RawPayload?.Payload ?? RawPayload;

			if (
				ShouldYieldToStockRenderer(
					RawPayload,

					SkyEditorAndOutputAdapter.NativeExtensionHostOwns(),
				)
			) {
				return;
			}

			const URIArg = ExtractSaveURIArg(Payload);

			const NotebookBytes =
				Payload && typeof Payload === "object"
					? (Payload.bytes ?? Payload.notebookBytes)
					: undefined;

			let Resolved: unknown = URIArg ?? null;

			try {
				const Services: any = ReadCelService();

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
					const Bytes = DecodeBase64(NotebookBytes);

					if (!Bytes) {
						throw new Error("Sky:WorkspaceSave:InvalidBase64");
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

		async (RawPayload: any) => {
			const RequestIdentifier =
				typeof RawPayload?.RequestIdentifier === "string"
					? RawPayload.RequestIdentifier
					: undefined;

			if (
				ShouldYieldToStockRenderer(
					RawPayload,

					SkyEditorAndOutputAdapter.NativeExtensionHostOwns(),
				)
			) {
				return;
			}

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

		async (RawPayload: any) => {
			const RequestIdentifier =
				typeof RawPayload?.RequestIdentifier === "string"
					? RawPayload.RequestIdentifier
					: undefined;

			const Payload = RawPayload?.Payload ?? RawPayload;

			if (
				ShouldYieldToStockRenderer(
					RawPayload,

					SkyEditorAndOutputAdapter.NativeExtensionHostOwns(),
				)
			) {
				return;
			}

			const URIArg = ExtractSaveURIArg(Payload);

			let Resolved: unknown = URIArg ?? null;

			try {
				const Services: any = ReadCelService();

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

		async (RawPayload: any) => {
			const RequestIdentifier =
				typeof RawPayload?.RequestIdentifier === "string"
					? RawPayload.RequestIdentifier
					: undefined;

			const Payload = RawPayload?.Payload ?? RawPayload;

			if (!RequestIdentifier) return;

			// Ext-host duplicate of the stock `MainThreadBulkEdits` apply:
			// drop it without fabricating `true`. The stock renderer owns the
			// real applied result and settles the round trip. Mountain/Wind
			// requests apply here and resolve the real result.
			if (
				ShouldYieldToStockRenderer(
					RawPayload,

					SkyEditorAndOutputAdapter.NativeExtensionHostOwns(),
				)
			) {
				return;
			}

			try {
				// Normalize WorkspaceEdit to an ordered list of contiguous text
				// batches and file operations. Handles multiple wire shapes:
				//  1. { edits: [{resource|uri, edits|textEdits}] } - grouped entries
				//  2. { edits: [{resource, textEdit, versionId, metadata}] } - flat upstream text edits
				//  3. { edits: [{oldResource?, newResource?, options?, metadata?}] } - flat upstream file edits
				//  4. { _edits: [{_type, uri, edit|textEdit}] } - extHostTypes.WorkspaceEdit internal
				//  5. Raw array of entries
				type TextEntry = {
					resource: unknown;

					edits: unknown[];

					metadata?: unknown;

					versionId?: number;
				};

				type WorkspaceOperation =
					| { kind: "text"; entries: TextEntry[] }
					| { kind: "file"; op: any };

				const Operations: WorkspaceOperation[] = [];

				/** Appends one text edit to the current contiguous text batch. */
				const PushTextEdit = (
					Resource: unknown,

					Edit: unknown,

					Details?: { metadata?: unknown; versionId?: number },
				): void => {
					const StoredEdit =
						Edit &&
						typeof Edit === "object" &&
						(Details?.metadata !== undefined ||
							Details?.versionId !== undefined)
							? {
									...(Edit as Record<string, unknown>),

									...(Details.metadata !== undefined &&
									(Edit as any).metadata === undefined
										? { metadata: Details.metadata }
										: {}),

									...(Details.versionId !== undefined &&
									typeof (Edit as any).versionId !== "number"
										? { versionId: Details.versionId }
										: {}),
								}
							: Edit;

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
						Existing.edits.push(StoredEdit);

						if (
							Existing.metadata === undefined &&
							Details?.metadata !== undefined
						)
							Existing.metadata = Details.metadata;

						if (
							Existing.versionId === undefined &&
							Details?.versionId !== undefined
						)
							Existing.versionId = Details.versionId;
					} else {
						const Entry: TextEntry = {
							edits: [StoredEdit],
							resource: Resource,
						};

						if (Details?.metadata !== undefined)
							Entry.metadata = Details.metadata;

						if (Details?.versionId !== undefined)
							Entry.versionId = Details.versionId;

						Batch.push(Entry);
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
							// Text edit: keep the raw TextEdit (`_range`/`_newText`
							// or `range`/`newText`); ApplyEntriesToModels converts
							// it to the upstream 1-based TextEdit shape.
							const URI = NormalizeURI(E.uri);

							const RawEdit = E.edit ?? E.textEdit;

							if (URI && RawEdit) {
								PushTextEdit(URI, RawEdit, {
									metadata: E.metadata,
									versionId:
										typeof E.versionId === "number"
											? E.versionId
											: undefined,
								});
							}
						}

						if (Number(E._type) === 1) {
							// File operation (rename/create/delete); applied in
							// ext-host order relative to the surrounding text edits.
							Operations.push({ kind: "file", op: E });
						}
					} else {
						// Flat upstream file edits and legacy typed file
						// operations: { oldResource?, newResource?, options?,
						// metadata? } / { type, uri?, oldUri?, newUri? }.
						if (
							E.oldResource !== undefined ||
							E.newResource !== undefined ||
							typeof E.type === "string" ||
							E.from !== undefined ||
							E.to !== undefined
						) {
							Operations.push({ kind: "file", op: E });

							continue;
						}

						const Resource = E.resource ?? E.uri;

						const Edits = Array.isArray(E.edits)
							? E.edits
							: Array.isArray(E.textEdits)
								? E.textEdits
								: E.textEdit && typeof E.textEdit === "object"
									? [E.textEdit]
									: [];

						if (Resource && Edits.length > 0) {
							const Last =
								Operations.length > 0
									? Operations[Operations.length - 1]
									: undefined;

							const Entry: TextEntry = {
								edits: Edits,
								resource: NormalizeURI(Resource),
							};

							if (E.metadata !== undefined)
								Entry.metadata = E.metadata;

							if (typeof E.versionId === "number")
								Entry.versionId = E.versionId;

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
							).push(Entry);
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
						// extHostTypes FileEditType.File = 1 (`from`/`to`),
						// flat upstream `oldResource`/`newResource`, and legacy
						// `type = "create"|"rename"|"move"|"copy"|"delete"`
						// with `uri`/`oldUri`/`newUri` fields all normalize to
						// the same source/target/options view.
						const Options =
							FileOp.options && typeof FileOp.options === "object"
								? FileOp.options
								: {};

						const FromURI =
							FileOp.oldUri ?? FileOp.oldResource ?? FileOp.from;

						const ToURI =
							FileOp.newUri ?? FileOp.newResource ?? FileOp.to;

						const DeclaredType =
							typeof FileOp.type === "string" ? FileOp.type : "";

						const IsCopy =
							DeclaredType === "copy" ||
							Boolean(FromURI && ToURI && Options.copy === true);

						const IsCreate =
							DeclaredType === "create" ||
							(!FromURI && Boolean(ToURI || FileOp.uri));

						const IsDelete =
							DeclaredType === "delete" ||
							(Boolean(FromURI) &&
								!ToURI &&
								!IsCopy &&
								!IsCreate);

						const IsMove =
							DeclaredType === "rename" ||
							DeclaredType === "move" ||
							(Boolean(FromURI) && Boolean(ToURI) && !IsCopy);

						if (IsCopy) {
							if (!FromURI || !ToURI) return true;

							// No Mountain copy channel: route through the
							// workbench IBulkEditService as a ResourceFileEdit.
							const Result = await ApplyEntriesToModels([
								{
									metadata: FileOp.metadata,
									newResource: ToURI,
									oldResource: FromURI,
									options: { ...Options, copy: true },
								},
							]);

							return Result.Applied;
						}

						if (IsCreate) {
							const TargetURI = FileOp.uri ?? ToURI ?? undefined;

							if (TargetURI) {
								await Invoke("MountainIPCInvoke", {
									method: Channel.FileWriteFile,
									params: [TargetURI, ""],
								});
							}
						} else if (IsMove) {
							if (FromURI && ToURI) {
								await Invoke("MountainIPCInvoke", {
									method: Channel.FileRename,
									params: [
										FromURI,
										ToURI,
										{
											overwrite:
												Options.overwrite ?? false,
										},
									],
								});
							}
						} else if (IsDelete) {
							const TargetURI =
								FileOp.uri ??
								FileOp.oldUri ??
								FromURI ??
								undefined;

							if (TargetURI) {
								await Invoke("MountainIPCInvoke", {
									method: Channel.FileDelete,
									params: [
										TargetURI,
										{
											recursive:
												Options.recursive ?? false,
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

				// Runtime effect ledger: one WorkspaceEdit effect per round-trip
				// apply request that actually applied, correlated by the
				// request identifier. A duplicate application of the same
				// request increments the retained count.
				if (AppliedAll) {
					RecordEffect("WorkspaceEdit", {
						id: RequestIdentifier,

						requestId: RequestIdentifier,
					});
				}

				void ResolveUIRequest(RequestIdentifier, AppliedAll);
			} catch (Error) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					"[SkyBridge] applyEdit failed",

					{
						Detail:
							Error instanceof Error
								? Error.message
								: String(Error),
						Source: "InstallEditorAndOutput.ts:1928",
						Tag: "sky-bridge",
					},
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

		// Ext-host duplicate of the stock `MainThreadTextEditors.$tryShowTextDocument`:
		// drop it without fabricating a partial editor result. The stock
		// renderer owns the real editor id/selection and settles the round trip.
		if (
			ShouldYieldToStockRenderer(
				RawPayload,

				SkyEditorAndOutputAdapter.NativeExtensionHostOwns(),
			)
		) {
			return;
		}

		// Recomputes the workbench tab id `<groupId>~<editorId>-<typeId>-<uri>`
		// (the id `FlushTabsNow` sends) for the opened document, if the
		// workbench exposes its editor groups. `Protocol/Relay` maps the URI to
		// the ext-host editor id that `ExtHostDocumentsAndEditors` knows.
		const ComputeEditorID = (): string | undefined => {
			const Services: any = ReadCelService();

			const Groups: any[] = Array.isArray(Services?.EditorGroups?.groups)
				? Services.EditorGroups.groups
				: [];

			let Wanted = OpenDocumentURIText(URIValue);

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

			const URIString = OpenDocumentURIText(URIValue);

			if (!URIString) {
				Resolve(null);

				return;
			}

			if (IsExternalOpenScheme(OpenDocumentScheme(URIString))) {
				Resolve(
					(await OpenExternalURI(URIString))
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
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				"[SkyBridge] showTextDocument failed",

				{
					Detail:
						Error instanceof Error ? Error.message : String(Error),
					Source: "InstallEditorAndOutput.ts:2171",
					Tag: "sky-bridge",
				},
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

		// Ext-host duplicate of the stock `vscode.diff` command execution:
		// drop it without opening the diff twice; the stock renderer replies.
		if (
			ShouldYieldToStockRenderer(
				RawPayload,

				SkyEditorAndOutputAdapter.NativeExtensionHostOwns(),
			)
		) {
			return;
		}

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
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				"[SkyBridge] vscode.diff failed",

				{
					Detail:
						Error instanceof Error ? Error.message : String(Error),
					Source: "InstallEditorAndOutput.ts:2259",
					Tag: "sky-bridge",
				},
			);

			if (RequestIdentifier) {
				void ResolveUIRequest(RequestIdentifier, null);
			}
		}
	});

	// Fire-and-forget sibling of `sky://workspace/applyEdit` - same
	// IBulkEditService / direct-model apply path, no round-trip resolve.
	// Accepts grouped entries `{ edits: [{ resource|uri, edits|textEdits }] }`
	// (probe/legacy) and Mountain's `{ uri, edits: [rawTextEdit] }` shape
	// (`tryApplyEdits`, `WorkspaceProvider` and legacy `ApplyEdit` emit raw
	// edits with one top-level `uri`).
	await Register(SkyEvent.EditorApplyEdits, async (Payload: any) => {
		// Fire-and-forget sibling of the stock `$tryApplyEdits` mutation: an
		// ext-host duplicate must not apply the same entries a second time.
		// Mountain/Wind-origin frames still apply here.
		if (
			ShouldYieldToStockRenderer(
				Payload,

				SkyEditorAndOutputAdapter.NativeExtensionHostOwns(),
			)
		) {
			return;
		}

		const RawEdits: any[] = Array.isArray(Payload)
			? Payload
			: Array.isArray(Payload?.edits)
				? Payload.edits
				: [];

		if (!RawEdits.length) return;

		const SharedResource =
			Payload && !Array.isArray(Payload)
				? (Payload.resource ?? Payload.uri ?? null)
				: null;

		const Entries: any[] = [];

		let RawBatch: any[] = [];

		const FlushRawBatch = (): void => {
			if (RawBatch.length === 0) return;

			Entries.push({ edits: RawBatch, resource: SharedResource });

			RawBatch = [];
		};

		for (const Entry of RawEdits) {
			if (!Entry || typeof Entry !== "object") continue;

			const IsRawTextEdit =
				Entry.resource === undefined &&
				Entry.uri === undefined &&
				Entry.edits === undefined &&
				Entry.textEdits === undefined &&
				Entry.textEdit === undefined &&
				Entry.oldResource === undefined &&
				Entry.newResource === undefined &&
				Entry._type === undefined &&
				Entry.type === undefined &&
				(Entry.range !== undefined || Entry._range !== undefined);

			if (IsRawTextEdit && SharedResource) {
				RawBatch.push(Entry);
			} else {
				FlushRawBatch();

				Entries.push(Entry);
			}
		}

		FlushRawBatch();

		if (Entries.length === 0) return;

		const Applied = await ApplyEntriesToModels(Entries);

		// Runtime effect ledger: one EditApplied effect per fire-and-forget
		// apply that applied, correlated by the frame's correlation id when
		// present, else by the target resource URI.
		if (Applied.Applied) {
			const Correlation =
				Payload?.correlationID ??
				Payload?.CorrelationID ??
				Payload?.correlationId ??
				Payload?.RequestIdentifier ??
				SharedResource ??
				"editor/applyEdits";

			RecordEffect("EditApplied", {
				id: String(SharedResource ?? Correlation),

				requestId: String(Correlation),
			});
		}
	});

	// `InstallSkyBridge` can run before `__CEL_SERVICES__` is published, and
	// `sky:replay-events` emits retained output channels at that moment.
	// Keep the service-side work (channel registration, append/replace/show)
	// until `IOutputService` exists; the in-memory buffer is updated
	// immediately as before. The shared gate owns the FIFO queue, ready-event
	// listeners and bounded retry.
	const OutputGate = CreateServiceGate<any>({
		GetServices: () => ReadCelService(),

		Requires: [CelServiceKey.Output],
	});

	await Register(SkyEvent.OutputCreate, (Payload: any) => {
		const Decoded = OutputCreateDTOCodec.decode(Payload);

		const ID = Decoded.id;

		const Name = Decoded.name || ID;

		if (!ID) return;

		GetOrCreateChannel(ID, Name);

		OutputGate.WhenReady(() => {
			GetOrCreateChannel(ID, Name);
		});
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
		const Decoded = OutputAppendDTOCodec.decode(Payload);

		const Channel = Decoded.channel;

		const Text = Decoded.value;

		GetOrCreateChannel(Channel).push(Text);

		OutputGate.WhenReady(() => {
			try {
				ReadCelService(CelServiceKey.Output)
					?.getChannel?.(Channel)

					?.append?.(Text);
			} catch {
				/* swallow - never throw out of an append; the in-memory
				   snapshot above keeps the bridge consistent */
			}
		});

		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[SkyBridge] output/append channel=${Channel} len=${Text.length}`,

			{
				Source: "InstallEditorAndOutput.ts:2418",
				Tag: "output",
			},
		);
	});

	await Register(SkyEvent.OutputClear, (Payload: any) => {
		const Channel = OutputClearDTOCodec.decode(Payload).channel;

		if (!Channel) return;

		OutputChannels.set(Channel, []);

		OutputGate.WhenReady(() => {
			try {
				ReadCelService(CelServiceKey.Output)
					?.getChannel?.(Channel)

					?.clear?.();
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
		const Decoded = OutputReplaceDTOCodec.decode(Payload);

		const Channel = Decoded.channel;

		const Text = Decoded.value;

		if (!Channel) return;

		OutputChannels.set(Channel, [Text]);

		OutputGate.WhenReady(() => {
			try {
				ReadCelService(CelServiceKey.Output)
					?.getChannel?.(Channel)

					?.replace?.(Text);
			} catch {
				/* swallow */
			}
		});
	});

	const ShowOutput = (Payload: OutputShowDTO): void => {
		if (Payload.visible === false) return;

		const Channel = Payload.channel;

		// Prefer the live IOutputService - `showChannel(id, preserveFocus)`
		// reveals the panel AND switches to the requested channel, which
		// the generic `workbench.action.output.show` command can't do
		// without an extra argument shape that varies by VS Code version.
		try {
			const Services: any = ReadCelService();

			if (
				Channel &&
				typeof Services?.Output?.showChannel === "function"
			) {
				const Result = Services.Output.showChannel(
					Channel,

					Payload.preserveFocus === true,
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
		const Decoded = OutputShowDTOCodec.decode(Payload);

		if (Decoded.visible === false) return;

		OutputGate.WhenReady(() => ShowOutput(Decoded));
	});

	await Register(SkyEvent.OutputDispose, (Payload: any) => {
		const Channel = OutputDisposeDTOCodec.decode(Payload).channel;

		if (!Channel) return;

		OutputChannels.delete(Channel);

		OutputGate.WhenReady(() => {
			try {
				ReadCelService(CelServiceKey.Output)
					?.getChannel?.(Channel)

					?.dispose?.();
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
		const Channel = OutputHideDTOCodec.decode(Payload).channel;

		try {
			const Services: any = ReadCelService();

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
