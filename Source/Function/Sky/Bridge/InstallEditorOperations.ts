/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations.ts: bridges editor decorations, edits, reveals and editor-state events to Mountain IPC.
 *
 * @module Bridge/InstallEditorOperations
 *
 * ## Contract
 *
 * - Registers `SkyEvent.DecorationSetRanges` (routes each batch entry to matching editors via `setDecorationsByType("ext", key, rangesOrOptions)`, falling back to `setDecorations`), `SkyEvent.EditorApplyTextEdits` (applies `{ uri, edits }` through `executeEdits("extension-host", Ops)` in every mode, including native extension-host RPC), and `SkyEvent.EditorRevealRange` (calls `revealRange(MonacoRange, RevealType)`).
 * - Editor lookup MUST use full URI equality; unmatched URIs are reported through `RecordDiagnostic`.
 * - Subscribes `CodeEditorService.onDidChangeActiveCodeEditor` to send `sky:editor:activeChanged`, re-subscribes the active editor's cursor selection (`sky:editor:selectionChanged`), scroll (`sky:editor:visibleRangesChanged`, debounced 60 ms) and options (`sky:editor:optionsChanged`) events, disposing the previous selection listener on each switch. Skipped under `__LAND_EXTHOST_NATIVE_RPC__`: the stock renderer `MainThreadDocumentsAndEditors`/`MainThreadTextEditors` already send `$acceptDocumentsAndEditorsDelta`/`$acceptEditorPropertiesChanged`/`$acceptEditorPositionData` over the native MessagePort, so this legacy forwarder would be a second writer of the same ext-host state.
 * - Wires `onDidChangeModelContent` on existing and added editors, debounced 300 ms per URI and deduped by model version id; accumulates per-event change batches (or uses `getContentChanges()` when present) and sends incremental `{ uri, version, changes | batches }` on `sky:model:contentChanged`, falling back to `{ content, uri, version }` on first flush, empty/oversized delta or invoke failure; `onCodeEditorRemove` clears pending timers, version bookkeeping and listeners.
 * - Subscribes `TextFile.files.onDidSave`/`TextFile.onDidSave` to send `textFile:save`, `Editor.onDidActiveEditorChange` to hook diff `onDidUpdateDiff` and send `sky:editor:diffInformationChanged`, `Editor.onDidVisibleEditorsChange` to send `sky:editor:visibleChanged` (deduped), and `EditorGroups` group/tab events to send `sky:editor:tabsChanged` (coalesced 16 ms and deduped) and `sky:editor:viewColumnChanged` on moves. `AttachVisibleEditorsEvents` and `AttachTabEvents` are skipped under `__LAND_EXTHOST_NATIVE_RPC__`: the stock renderer `MainThreadDocumentsAndEditors`/`MainThreadEditorTabs` already send `$acceptVisibleEditorsChanged`/`$acceptEditorTabModel`/`$acceptTabOperation` over the native MessagePort, and the legacy tab ids (no trailing space) differ from stock ids, so a second writer would make the other path's `$acceptTabOperation` fail. The tab snapshot carries per-group `viewColumn` (1-based) and per-tab stable `id`, `input`, `isActive`, `isDirty`, `isPinned` and `isPreview`, so Mountain can diff it into `$acceptTabOperation` / `$acceptTabGroupUpdate` callbacks. `input` is the vanilla `AnyInputDto` (`kind` = `TabInputKind`) derived from the workbench editor input: merge, text, side-by-side text, notebook, custom editor (including custom-editor-compatible inputs), webview, terminal, diff (text or notebook), interactive, chat, and multi-diff; only inputs outside every known kind become `{ kind: 0 }` (`UnknownInput`). State machine: `TabOpened` (workbench group-model snapshot) -> `InputResolved` (`DescribeTabInput` attaches the `AnyInputDto`) -> `Notified` (`sky:editor:tabsChanged`).
 * - Tab close: registers `SkyEvent.EditorTabClose` (`sky://editor/tab-close`) and `SkyEvent.EditorTabGroupClose` (`sky://editor/tab-group-close`) emitted by `MainThreadEditors` `closeTab`/`closeGroup`; resolves the requested tabs/groups against `__CEL_SERVICES__.EditorGroups` and closes them through `group.closeEditors(editors, { preserveFocus })` / `group.closeAllEditors()` (falling back to `IEditorService.closeEditors`/`closeEditor`), then removes emptied groups with `EditorGroups.removeGroup(group)`.
 *
 * ## Limits
 *
 * - All workbench event wiring is wrapped in `try`/`catch` and split into idempotent attach sections (`AttachCodeEditorEvents`, `AttachModelContent`, `AttachSaveEvents`, `AttachDiffEvents`, `AttachVisibleEditorsEvents`, `AttachTabEvents`, `AttachInsetCloseEvents`). Each section runs at install and again on every `cel:services-ready`, so save, active-editor, model-content, diff, visible-editor, tab/group and inset-close listeners attach when the workbench services appear late; a section whose service/event is still absent stays unattached for the next retry, and a section already attached never double-subscribes.
 * - Listener errors are swallowed; IPC failures are ignored via `.catch(() => {})`.
 * - Range conversion accepts both VS Code 0-based (`_start._line`/`_start._character`) and Monaco 1-based (`startLineNumber`/`startColumn`) shapes; missing values default to line/column `1`.
 * - `sky:editor:optionsChanged` reads `tabSize` via `getOptions().get(undefined)`, so the tab size is only reported if that call returns a number.
 * - `sky:editor:tabsChanged` carries `id`, `label`, `uri`, `input`, `isActive`, `isDirty`, `isPinned`, `isPreview` per tab and `viewColumn` (1-based) per group. The input kind is duck-typed from the editor input's `typeId`/`viewType`/`resource` (Sky cannot import the bundled workbench classes), so a future workbench input type outside the mapping list is reported as `UnknownInput` until added; URIs are sent as strings (Cocoon normalizes them to `URIComponents`).
 * - Editor insets and data channels: mirrors `sky://editor/inset-created`/`inset-disposed`/`inset-message`/`inset-set-html`/`inset-set-options` into a per-handle map and `cel:editor:inset-*` DOM events; relays `cel:editor:inset-from-webview` as `cocoon:notify` `ExtHostEditorInsets$onDidReceiveMessage` and host-editor close as `ExtHostEditorInsets$onDidDispose`; relays `DataChannelService.onDidSendData` and `cel:data-channel:send` as `ExtHostDataChannels$onDidReceiveData`; publishes `LinkPresentationService.linkPresentationRules` as `ExtHostDataChannels$acceptLinkPresentationRules`.
 * - Inset paint: when `__CEL_SERVICES__.WebviewService`/`Webview` (`IWebviewService`) and a matching code editor are exposed, `inset-created` paints a real editor view zone (vanilla `EditorWebviewZone`: `afterLineNumber = line`, `afterColumn = 1`, `heightInLines = height`, `zIndex = 10`) and mounts an `IWebviewElement` created with `createWebviewElement({ title: undefined, options: { enableFindWidget: false }, contentOptions, extension })`; `inset-set-html` calls `setHtml`, `inset-set-options` replaces `contentOptions`, `inset-message` calls `postMessage`, webview `onMessage` is relayed as `ExtHostEditorInsets$onDidReceiveMessage`, and `inset-disposed`/host-editor close removes the zone and disposes the webview. The state mirror and `cel:editor:inset-*` DOM events still fire in every case.
 * - No link-presentation preview UI exists; this section only publishes rules for the exposed services.
 * - Close intent is best-effort and not awaited: without an exposed `EditorGroups`/`Editor` service, or without a matching tab/group, the request is dropped and the next `sky:editor:tabsChanged` snapshot restores Mountain's mirror (a closed tab re-opens); a dirty-editor veto likewise re-opens the tab on the next snapshot. Only the main editor part's groups (`EditorGroups.groups`) are resolved.
 */

import {
	CreateDebounce,
	ScheduleTimeout,
	SystemClock,
	type Debounce,
	type Timer,
} from "@codeeditorland/common/Target/Function/Clock.js";

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { SkyEditorOperationsAdapter } from "../../../Generated/Bridge/SkyBridgeAdapters/EditorOperations.js";

import { OnServicesReady } from "./ServiceReadiness.js";

import { ShouldYieldToStockRenderer } from "./StockEffect.js";

import { ReviveURIOrValue } from "./URI.js";

/**
 * Vanilla `TabInputKind` numeric values (compiled
 * `vs/workbench/api/common/extHost.protocol.js`): `UnknownInput` 0,
 * `TextInput` 1, `TextDiffInput` 2, `TextMergeInput` 3, `NotebookInput` 4,
 * `NotebookDiffInput` 5, `CustomEditorInput` 6, `WebviewEditorInput` 7,
 * `TerminalEditorInput` 8, `InteractiveEditorInput` 9, `ChatEditorInput` 10,
 * `MultiDiffEditorInput` 11.
 */
const TabInputKind = {

	ChatEditor: 10,

	CustomEditor: 6,

	InteractiveEditor: 9,

	MultiDiffEditor: 11,

	NotebookDiff: 5,

	NotebookInput: 4,

	TerminalEditor: 8,

	TextDiff: 2,

	TextInput: 1,

	TextMerge: 3,

	Unknown: 0,

	WebviewEditor: 7,
} as const;

/**
 * Workbench editor-input `typeId`s whose inputs are plain text resources
 * (`AbstractTextResourceEditorInput` subclasses: file, resource, untitled and
 * perfview text editors; `MergeEditorInput` is handled before them).
 */
const TextInputTypeIDs = [
	"workbench.editors.files.fileEditorInput",

	"workbench.editors.resourceEditorInput",

	"workbench.editors.untitledEditorInput",

	"workbench.contrib.perfview",
];

/** Workbench editor-input `typeId`s that are `NotebookEditorInput` instances. */
const NotebookInputTypeIDs = [
	"workbench.input.notebook",

	"workbench.editorinputs.replEditorInput",
];

/** Reads a workbench editor input's `typeId`. */
const InputTypeIDOf = (Input: any): string =>
	typeof Input?.typeId === "string" ? Input.typeId : "";

/** Converts a URI-like value to its string form. */
const InputURIText = (Value: any): string => {

	try {
		if (typeof Value === "string") return Value;

		return Value?.toString?.() ?? "";
	} catch {
		return "";
	}
};

/** Reads a workbench editor input's resource as a URI string. */
const InputResourceText = (Input: any): string =>
	InputURIText(Input?.resource ?? Input?.editorInput?.resource);

/**
 * Maps a workbench editor input to the vanilla `AnyInputDto` shape expected by
 * the compiled `extHostEditorTabs` (`IEditorTabDto.input`), mirroring
 * `mainThreadEditorTabs._editorInputToDto` in the same order:
 * merge -> text -> side-by-side -> notebook -> custom editor ->
 * custom-editor-compatible -> webview -> terminal -> diff -> interactive ->
 * chat -> multi-diff. Only inputs outside every known kind become
 * `UnknownInput` (`kind: 0`).
 */
const DescribeTabInput = (Editor: any, FallbackURI: string): any => {

	try {
		const TypeID = InputTypeIDOf(Editor);

		const Resource = InputResourceText(Editor) || FallbackURI;

		if (TypeID === "mergeEditor.Input") {
			const Base = InputURIText(Editor?.base);

			const Input1 = InputURIText(Editor?.input1?.uri);

			const Input2 = InputURIText(Editor?.input2?.uri);

			const Result =
				InputURIText(Editor?.resource ?? Editor?.result) || Resource;

			return Base && Input1 && Input2 && Result
				? {
						base: Base,

						input1: Input1,

						input2: Input2,

						kind: TabInputKind.TextMerge,

						result: Result,
					}

				: { kind: TabInputKind.Unknown };
		}

		if (TextInputTypeIDs.includes(TypeID)) {
			return Resource
				? { kind: TabInputKind.TextInput, uri: Resource }

				: { kind: TabInputKind.Unknown };
		}

		if (TypeID === "workbench.editorinputs.sidebysideEditorInput") {
			const Primary = Editor?.primary;

			const Secondary = Editor?.secondary;

			const PrimaryURI = InputResourceText(Primary);

			const SecondaryURI = InputResourceText(Secondary);

			return TextInputTypeIDs.includes(InputTypeIDOf(Primary)) &&
				TextInputTypeIDs.includes(InputTypeIDOf(Secondary)) &&
				PrimaryURI &&
				PrimaryURI === SecondaryURI
				? { kind: TabInputKind.TextInput, uri: PrimaryURI }

				: { kind: TabInputKind.Unknown };
		}

		if (NotebookInputTypeIDs.includes(TypeID)) {
			return Resource
				? {
						kind: TabInputKind.NotebookInput,

						notebookType: String(Editor?.viewType ?? ""),

						uri: Resource,
					}

				: { kind: TabInputKind.Unknown };
		}

		if (TypeID === "workbench.editors.webviewEditor") {
			return Resource
				? {
						kind: TabInputKind.CustomEditor,

						uri: Resource,

						viewType: String(Editor?.viewType ?? ""),
					}

				: { kind: TabInputKind.Unknown };
		}

		if (
			typeof Editor?.customEditorViewType === "string" &&
			Resource.length > 0
		) {
			return {
				kind: TabInputKind.CustomEditor,

				uri: Resource,

				viewType: Editor.customEditorViewType,
			};
		}

		if (TypeID === "workbench.editors.webviewInput") {
			return {
				kind: TabInputKind.WebviewEditor,

				viewType: String(Editor?.viewType ?? ""),
			};
		}

		if (TypeID === "workbench.editors.terminal") {
			return { kind: TabInputKind.TerminalEditor };
		}

		if (TypeID === "workbench.input.diffNotebookInput") {
			const Original = InputResourceText(Editor?.original);

			const Modified = InputResourceText(Editor?.modified);

			return Original && Modified
				? {
						kind: TabInputKind.NotebookDiff,

						modified: Modified,

						notebookType: String(Editor?.viewType ?? ""),

						original: Original,
					}

				: { kind: TabInputKind.Unknown };
		}

		if (TypeID === "workbench.editors.diffEditorInput") {
			const Original = Editor?.original;

			const Modified = Editor?.modified;

			if (
				TextInputTypeIDs.includes(InputTypeIDOf(Original)) &&
				TextInputTypeIDs.includes(InputTypeIDOf(Modified))
			) {
				const OriginalURI = InputResourceText(Original);

				const ModifiedURI = InputResourceText(Modified);

				if (OriginalURI && ModifiedURI) {
					return {
						kind: TabInputKind.TextDiff,

						modified: ModifiedURI,

						original: OriginalURI,
					};
				}
			}

			if (
				NotebookInputTypeIDs.includes(InputTypeIDOf(Original)) &&
				NotebookInputTypeIDs.includes(InputTypeIDOf(Modified))
			) {
				const OriginalURI = InputResourceText(Original);

				const ModifiedURI = InputResourceText(Modified);

				if (OriginalURI && ModifiedURI) {
					return {
						kind: TabInputKind.NotebookDiff,

						modified: ModifiedURI,

						notebookType: String(Original?.viewType ?? ""),

						original: OriginalURI,
					};
				}
			}

			return { kind: TabInputKind.Unknown };
		}

		if (TypeID === "workbench.input.interactive") {
			const InputBoxURI = InputURIText(Editor?.inputResource);

			return Resource && InputBoxURI
				? {
						inputBoxUri: InputBoxURI,

						kind: TabInputKind.InteractiveEditor,

						uri: Resource,
					}

				: { kind: TabInputKind.Unknown };
		}

		if (TypeID === "workbench.input.chatSession") {
			return { kind: TabInputKind.ChatEditor };
		}

		if (TypeID === "workbench.input.multiDiffEditor") {
			let Items: any[] = [];

			let Resources: any;

			try {
				Resources = Editor?.resources?.get?.();
			} catch {
				Resources = undefined;
			}

			if (!Array.isArray(Resources)) Resources = Editor?.initialResources;

			if (Array.isArray(Resources)) Items = Resources;

			return {
				diffEditors: Items.map((Item: any) => {
					const Original = InputURIText(Item?.originalUri);

					const Modified = InputURIText(Item?.modifiedUri);

					return Original && Modified
						? {
								kind: TabInputKind.TextDiff,

								modified: Modified,

								original: Original,
							}

						: undefined;
				}).filter(Boolean),

				kind: TabInputKind.MultiDiffEditor,
			};
		}

		return { kind: TabInputKind.Unknown };
	} catch {
		return { kind: TabInputKind.Unknown };
	}
};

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
		// Stock renderer `MainThreadEditors` already applies the raw
		// `$trySetDecorations` / `$trySetDecorationsFast` ranges under native
		// RPC. Applying the same ranges here would paint every decoration twice
		// and race the stock owner's removal. Keep the handler for non-native
		// shells only.
		if (SkyEditorOperationsAdapter.NativeExtensionHostOwns()) return;

		const CodeEditorService = (GetServices() as any)?.CodeEditorService;

		const Entries: any[] = Array.isArray(Payload?.batch)

			? Payload.batch
			: [Payload];

		for (const Entry of Entries) {
			try {
				const Key = Entry?.decorationTypeKey;

				const URI = Entry?.uri;

				const RangesOrOptions = Entry?.rangesOrOptions ?? [];

				if (!Key || !URI) continue;

				const Editors: any[] =
					CodeEditorService?.listCodeEditors?.() ?? [];

				let Matched = false;

				for (const Ed of Editors) {
					try {
						// Full-URI equality only - suffix matching bled
						// decorations into unrelated editors that merely
						// share a basename (e.g. every `index.ts`).
						if (Ed?.getModel?.()?.uri?.toString?.() !== URI) {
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
					RecordDiagnostic(
						DiagnosticEvent.BridgeServiceCallFailed,

						`[SkyBridge] decoration/set-ranges: no editor matches ${URI}`,

						{
							Source: "InstallEditorOperations.ts:455",
							Tag: "sky-bridge",
						},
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
	await Register(SkyEvent.EditorApplyTextEdits, async (Payload: any) => {
		// Stock renderer `MainThreadTextEditors` already applies the raw
		// `$tryApplyEdits` / `$tryInsertSnippet` mutations under native RPC.
		// A stamped ext-host duplicate would insert the text twice and corrupt
		// version/undo state, so drop it. Mountain/Wind-origin and legacy
		// unstamped frames still apply here with the real editor result.
		if (
			ShouldYieldToStockRenderer(
				Payload,

				SkyEditorOperationsAdapter.NativeExtensionHostOwns(),
			)
		)

			return;

		const Services: any = GetServices() as any;

		const CodeEditorService =
			Services?.CodeEditorService ?? Services?.CodeEditor;

		const URI = Payload?.uri;

		const Edits: any[] = Array.isArray(Payload?.edits) ? Payload.edits : [];

		if (!URI || !Edits.length) return;

		// Convert to Monaco edit operations (1-based ranges). Handles VS Code
		// 0-based ranges (_start._line) and Monaco 1-based ranges.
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

		const Operations = Edits.filter(
			(E: any) => E && typeof E === "object",
		).map((E: any) => {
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

		if (!Operations.length) return;

		/** Text form of a URI string, URI instance or serialized components. */
		const ResourceText = (Raw: any): string => {
			if (!Raw) return "";

			if (typeof Raw === "string") return Raw;

			if (typeof Raw === "object") {
				const Scheme = Raw.scheme ?? Raw._scheme;

				const Path = Raw.path ?? Raw._path;

				if (
					typeof Scheme === "string" &&
					typeof Path === "string" &&
					Path
				) {
					const Authority = Raw.authority ?? Raw._authority ?? "";

					const Query = Raw.query ?? Raw._query ?? "";

					const Fragment = Raw.fragment ?? Raw._fragment ?? "";

					return `${Scheme}://${Authority}${Path}${
						Query ? `?${Query}` : ""
					}${Fragment ? `#${Fragment}` : ""}`;
				}

				if (
					typeof Raw.toString === "function" &&
					Raw.toString !== Object.prototype.toString
				) {
					const Text = Raw.toString();

					if (Text && Text !== "[object Object]") return Text;
				}
			}

			return "";
		};

		/** Decoded, drive-case-folded key used to match the open model URI. */
		const CanonicalKey = (Raw: any): string => {
			const Text = ResourceText(Raw);

			if (!Text) return "";

			let Scheme = "file";

			let Authority = "";

			let Path = "";

			let Query = "";

			let Fragment = "";

			try {
				const Parsed =
					typeof Services?.URI?.parse === "function"
						? Services.URI.parse(Text)

						: null;

				if (Parsed) {
					Scheme = String(Parsed.scheme ?? "file");

					Authority = String(Parsed.authority ?? "");

					Path = String(Parsed.path ?? "");

					Query = String(Parsed.query ?? "");

					Fragment = String(Parsed.fragment ?? "");
				}
			} catch {
				/* fall back to the regex below */
			}

			if (!Path) {
				const Match =
					/^([a-zA-Z][a-zA-Z0-9+.-]*):(?:\/\/([^/?#]*))?([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/.exec(
						Text,
					);

				if (Match) {
					Scheme = Match[1] ?? "file";

					Authority = Match[2] ?? "";

					Path = Match[3] ?? "";

					Query = Match[4] ?? "";

					Fragment = Match[5] ?? "";

					try {
						Path = decodeURIComponent(Path);
					} catch {
						/* keep raw */
					}
				}
			}

			Scheme = Scheme.toLowerCase();

			if (Scheme === "file") {
				Authority = Authority.toLowerCase();

				Path = Path.replace(/\\/g, "/");

				if (/^\/[a-zA-Z]%3[aA](\/|$)/.test(Path))

					Path = Path.replace(/^(\/[a-zA-Z])%3[aA]/, "$1:");

				if (/^\/[a-zA-Z]:(\/|$)/.test(Path)) Path = Path.toLowerCase();
			}

			return `${Scheme}://${Authority}${Path}?${Query}#${Fragment}`;
		};

		const WantedText = ResourceText(URI);

		const WantedKey = CanonicalKey(URI);

		let Models: any[] = [];

		try {
			Models = Services?.Models?.getModels?.() ?? [];
		} catch {
			Models = [];
		}

		let Model: any = null;

		for (const Candidate of Models) {
			try {
				if (
					String(Candidate?.uri ?? "") === WantedText ||
					(WantedKey && CanonicalKey(Candidate?.uri) === WantedKey)
				) {
					Model = Candidate;

					break;
				}
			} catch {
				/* skip candidate */
			}
		}

		let Applied = false;

		const Editors: any[] = CodeEditorService?.listCodeEditors?.() ?? [];

		for (const Ed of Editors) {
			try {
				let EditorText = "";

				let EditorKey = "";

				try {
					EditorText = String(Ed?.getModel?.()?.uri ?? "");

					EditorKey = CanonicalKey(Ed?.getModel?.()?.uri);
				} catch {
					continue;
				}

				if (EditorText !== WantedText && EditorKey !== WantedKey)

					continue;

				if (typeof Ed.executeEdits !== "function") continue;

				if (Ed.executeEdits("extension-host", Operations) !== false) {
					Applied = true;

					break;
				}
			} catch {
				/* try the next editor or the model fallback */
			}
		}

		// `executeEdits` returns false when the editor is read-only or detached,
		// and a canonical-only match may miss the editor list. Fall back to the
		// same flat ResourceTextEdit path that `sky://editor/applyEdits` uses.
		let Resource: any = Model?.uri ?? null;

		if (!Resource) {
			try {
				if (typeof Services?.URI?.revive === "function") {
					Resource = Services.URI.revive({
						authority: URI?.authority ?? URI?._authority ?? "",

						fragment: URI?.fragment ?? URI?._fragment ?? "",

						path: URI?.path ?? URI?._path ?? "",

						query: URI?.query ?? URI?._query ?? "",

						scheme: URI?.scheme ?? URI?._scheme ?? "file",
					});
				}
			} catch {
				Resource = null;
			}
		}

		if (
			!Applied &&
			Resource &&
			typeof Services?.BulkEdit?.apply === "function"
		) {
			try {
				const Result = await Services.BulkEdit.apply(
					Operations.map((Operation: any) => ({
						resource: Resource,

						textEdit: {
							range: Operation.range,

							text: Operation.text,
						},
					})),
				);

				Applied =
					Result &&
					typeof Result === "object" &&
					typeof Result.isApplied === "boolean"
						? Result.isApplied
						: Result === false
							? false
							: true;
			} catch {
				Applied = false;
			}
		}

		if (!Applied && Model && typeof Model.applyEdits === "function") {
			try {
				Model.applyEdits(Operations);

				Applied = true;
			} catch {
				Applied = false;
			}
		}

		if (!Applied) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`[SkyBridge] editor/apply-text-edits: no editor matches ${WantedText || URI}`,

				{
					Source: "InstallEditorOperations.ts:786",
					Tag: "sky-bridge",
				},
			);
		}
	});

	// ---- Sky → Mountain: push active editor and selection state ----
	// Wire into the workbench's ICodeEditorService events so Mountain
	// (and through it, Cocoon) always knows the current editor and
	// selection.
	let CodeEditorEventsAttached = false;

	/**
	 * Attaches the active-editor/selection/scroll/options forwarders once
	 * `ICodeEditorService.onDidChangeActiveCodeEditor` is exposed. Idempotent:
	 * re-run from `cel:services-ready` when the workbench services arrive late.
	 */
	const AttachCodeEditorEvents = (): void => {
		if (
			CodeEditorEventsAttached ||
			SkyEditorOperationsAdapter.NativeExtensionHostOwns()
		)

			return;

		try {
			const CodeEditorService = (GetServices() as any)?.CodeEditorService;

			if (
				typeof CodeEditorService?.onDidChangeActiveCodeEditor !==
				"function"
			)

				return;

			CodeEditorEventsAttached = true;

			// Resolve the view column (1-based) for the active editor group.
			// `EditorGroups.activeGroup.index` is 0-based, so we add 1.
			// Falls back to 1 when the service isn't yet available.
			/** Resolves the active group's 1-based view column, defaulting to `1`. */
			const GetViewColumn = (): number => {
				try {
					const Index = (GetServices() as any)?.EditorGroups
						?.activeGroup?.index;

					return typeof Index === "number" ? Index + 1 : 1;
				} catch {
					return 1;
				}
			};

			// Single onDidChangeActiveCodeEditor subscription handles both
			// sky:editor:activeChanged AND selection-change wiring. Two separate
			// subscriptions caused the service event to fire twice on every editor
			// switch - once per listener - doubling all downstream IPC calls.
			{
				// Disposers for the active editor's selection, scroll and
				// options listeners. All of them are released on the next
				// editor switch; dropping the scroll/options disposables made
				// VS Code's dev disposable tracker report `[LEAKED DISPOSABLE]`
				// once the previous editor was collected.
				const ActiveEditorDisposables: Array<() => void> = [];

				/** Track an event subscription returned as IDisposable or a cleanup function. */
				const KeepDisposable = (Value: any): void => {
					if (Value && typeof Value.dispose === "function") {
						ActiveEditorDisposables.push(() => Value.dispose());
					} else if (typeof Value === "function") {
						ActiveEditorDisposables.push(Value);
					}
				};

				/** Release every listener owned by the previously active editor. */
				const ReleaseActiveEditorDisposables = (): void => {
					for (const Dispose of ActiveEditorDisposables.splice(0)) {
						try {
							Dispose();
						} catch {}
					}
				};

				// Shared across editor switches so the teardown below can
				// clear a flush still pending from the previous editor.
				let ScrollFlushTimer: Timer | undefined;

				CodeEditorService.onDidChangeActiveCodeEditor((Ed: any) => {
					// Fire active-editor IPC (was the first standalone subscription).
					try {
						const URI = Ed?.getModel?.()?.uri?.toString?.();

						if (URI) {
							Invoke("MountainIPCInvoke", {
								method: "sky:editor:activeChanged",
								params: [
									{
										selections: Ed?.getSelections?.() ?? [],
										uri: URI,
										viewColumn: GetViewColumn(),
									},
								],
							}).catch(() => {});
						}
					} catch {}

					// Dispose the previous editor's listeners to prevent
					// unbounded accumulation (one permanent listener set per
					// switch) and to release their disposables.
					ReleaseActiveEditorDisposables();

					ScrollFlushTimer?.Cancel();

					ScrollFlushTimer = undefined;

					if (!Ed) return;

					KeepDisposable(
						Ed.onDidChangeCursorSelection?.((E: any) => {
							try {
								const URI = Ed.getModel?.()?.uri?.toString?.();

								if (!URI) return;

								Invoke("MountainIPCInvoke", {
									method: "sky:editor:selectionChanged",
									params: [
										{
											selections: E?.selection
												? [
														E.selection,
														...(E.secondarySelections ??
															[]),
													]
												: [],
											uri: URI,
											viewColumn: GetViewColumn(),
										},
									],
								}).catch(() => {});
							} catch {}
						}),
					);

					// Scroll / visible-ranges change. Monaco's
					// `onDidScrollChange` fires per frame while the user
					// scrolls; debounce to 60ms so we ship at most ~16fps
					// of IPC. Payload mirrors VS Code's
					// `TextEditorVisibleRangesChangeEvent` shape - a
					// single `visibleRanges` array. Subscribers (code lens
					// providers, "Open Reference in Peek View", `vscode.git`'s
					// minimap) consume this to lazy-load decorations.
					const ScrollDisposable = Ed.onDidScrollChange?.(() => {
						if (ScrollFlushTimer !== undefined) return;

						ScrollFlushTimer = ScheduleTimeout(
							SystemClock,

							() => {
								ScrollFlushTimer = undefined;

								try {
									const URI =
										Ed.getModel?.()?.uri?.toString?.();

									if (!URI) return;

									const VisibleRanges =
										typeof Ed.getVisibleRanges ===
										"function"
											? Ed.getVisibleRanges()

											: [];

									Invoke("MountainIPCInvoke", {
										method: "sky:editor:visibleRangesChanged",
										params: [
											{
												uri: URI,
												viewColumn: GetViewColumn(),
												visibleRanges: VisibleRanges,
											},
										],
									}).catch(() => {});
								} catch {
									/* swallow */
								}
							},

							60,
						);
					});

					KeepDisposable(ScrollDisposable);

					// Editor option changes (tab size, word wrap, etc.).
					// VS Code exposes `TextEditorOptions`; the workbench's
					// option-mutation surfaces fire `onDidChangeConfiguration`
					// on Monaco. Forward the resolved options so the
					// `vscode.window.onDidChangeTextEditorOptions` event
					// fires for extensions reading active editor options.
					const ConfigurationDisposable =
						Ed.onDidChangeConfiguration?.((E: any) => {
							try {
								const URI = Ed.getModel?.()?.uri?.toString?.();

								if (!URI) return;

								const TabSize = Ed.getOptions?.()?.get?.(
									/* EditorOption.tabSize */ undefined,
								);

								const InsertSpaces =
									Ed.getModel?.()?.getOptions?.()

										?.insertSpaces;

								Invoke("MountainIPCInvoke", {
									method: "sky:editor:optionsChanged",
									params: [
										{
											options: {
												changedConfiguration: E,
												insertSpaces:
													typeof InsertSpaces ===
													"boolean"
														? InsertSpaces
														: undefined,
												tabSize:
													typeof TabSize === "number"
														? TabSize
														: undefined,
											},
											uri: URI,
											viewColumn: GetViewColumn(),
										},
									],
								}).catch(() => {});
							} catch {
								/* swallow */
							}
						});

					KeepDisposable(ConfigurationDisposable);
				});
			}
		} catch {
			/* workbench events unavailable at install */
		}
	};

	AttachCodeEditorEvents();

	let ModelContentAttached = false;

	/**
	 * Attaches Monaco model-content forwarding (debounced incremental
	 * `sky:model:contentChanged`) once `ICodeEditorService` is exposed.
	 * Idempotent so a late `cel:services-ready` re-attaches the listeners.
	 */
	const AttachModelContent = (): void => {
		if (ModelContentAttached) return;

		try {
			const CodeEditorService = (GetServices() as any)?.CodeEditorService;

			if (
				!CodeEditorService ||
				SkyEditorOperationsAdapter.NativeExtensionHostOwns()
			)

				return;

			ModelContentAttached = true;

			// Wire Monaco model content changes → Mountain → Cocoon `onDidChangeTextDocument`.
			// Debounce at 300ms per model so fast typists don't flood Mountain with IPC.
			// This is the critical path for LSP (diagnostics, completions, etc.) to see
			// up-to-date content.
			//
			// Sending the whole document on every flush made each keystroke burst
			// O(document) over IPC. Accumulate the per-event `e.changes` batches and
			// ship them incrementally instead; full text is only sent when a delta
			// cannot be trusted (first flush, empty/oversized delta, invoke error).
			{
				const PendingChanges = new Map<string, Debounce<[]>>();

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

						text:
							typeof Change?.text === "string" ? Change.text : "",
					};
				};

				/** Normalises a list of Monaco changes, dropping non-objects. */
				const NormalizeChanges = (Changes: any): any[] =>
					Array.isArray(Changes)

						? Changes.filter(
								(Change) =>
									Change && typeof Change === "object",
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
					if (typeof Model?.getContentChanges !== "function")

						return null;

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
				const SendFullContent = (
					Ed: any,

					URI: string,

					Version: number,
				) => {
					try {
						Invoke("MountainIPCInvoke", {
							method: "sky:model:contentChanged",
							params: [
								{
									content:
										Ed?.getModel?.()?.getValue?.() ?? "",
									uri: URI,
									version: Version,
								},
							],
						}).catch(() => {});
					} catch {
						/* swallow */
					}
				};

				/** Sends the model content for `Ed` if its version changed since the last flush. */
				const FlushChanges = (Ed: any) => {
					const Model = Ed?.getModel?.();

					const URI = Model?.uri?.toString?.();

					if (!URI) return;

					const Version = Model?.getVersionId?.() ?? 1;

					if (LastFlushedVersion.get(URI) === Version) {
						PendingBatches.delete(URI);

						ForceFull.delete(URI);

						return;
					}

					const PreviousVersion = LastFlushedVersion.get(URI);

					const Forced = ForceFull.has(URI);

					ForceFull.delete(URI);

					let Batches = PendingBatches.get(URI) ?? [];

					PendingBatches.delete(URI);

					// Prefer the runtime's accumulated changes when available; they
					// may be coalesced more tightly than our per-event accumulator.
					const RuntimeBatches = Forced
						? null
						: ReadModelContentChanges(
								Model,

								Version,

								PreviousVersion,
							);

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
						ChangeCount <= 2_048 &&
						DeltaBytes <= MaxDeltaBytes;

					LastFlushedVersion.set(URI, Version);

					if (!UseDelta) {
						SendFullContent(Ed, URI, Version);

						return;
					}

					// A failed delta must not silently drop the edit: resend the
					// full text for the same version.
					Invoke("MountainIPCInvoke", {
						method: "sky:model:contentChanged",
						params: [
							Batches.length === 1
								? {
										changes: Batches[0]!.changes,

										uri: URI,

										version: Version,
									}

								: ({
										batches: Batches.map((Batch) => ({
											changes: Batch.changes,
											version: Batch.version,
										})),

										uri: URI,

										version: Version,
									} satisfies any),
						],
					}).catch(() => {
						SendFullContent(Ed, URI, Version);
					});
				};

				/** Wires a debounced content listener onto `Ed` once and stores its disposable. */
				const SetupEditorListener = (Ed: any) => {
					if (!Ed || (Ed as any).__celContentListened) return;

					(Ed as any).__celContentListened = true;

					const D = Ed.onDidChangeModelContent?.((E: any) => {
						const Model = Ed?.getModel?.();

						const URI = Model?.uri?.toString?.() ?? "";

						if (!URI) return;

						const Version =
							typeof E?.versionId === "number"
								? E.versionId
								: (Model?.getVersionId?.() ?? 1);

						// Dedupe by version: repeated events for the same model
						// version carry nothing new.
						const Flushed = LastFlushedVersion.get(URI);

						if (Flushed !== undefined && Version <= Flushed) return;

						const Changes = NormalizeChanges(E?.changes);

						if (!Changes.length) {
							// No delta available: this window must send full text.
							PendingBatches.delete(URI);

							ForceFull.add(URI);
						} else if (!ForceFull.has(URI)) {
							const Queued = PendingBatches.get(URI) ?? [];

							const Last = Queued.length
								? Queued[Queued.length - 1]!.version
								: undefined;

							if (Last !== undefined && Version <= Last) return;

							Queued.push({ changes: Changes, version: Version });

							PendingBatches.set(URI, Queued);
						}

						let Pending = PendingChanges.get(URI);

						if (Pending === undefined) {
							Pending = CreateDebounce<[]>(
								SystemClock,

								() => {
									PendingChanges.delete(URI);

									FlushChanges(Ed);
								},

								300,
							);

							PendingChanges.set(URI, Pending);
						}

						Pending.Trigger();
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
						const URI = Ed?.getModel?.()?.uri?.toString?.() ?? "";

						if (URI) {
							const Pending = PendingChanges.get(URI);

							Pending?.Dispose();

							PendingChanges.delete(URI);

							PendingBatches.delete(URI);

							ForceFull.delete(URI);

							LastFlushedVersion.delete(URI);
						}

						ContentDisposables.get(Ed)?.();

						ContentDisposables.delete(Ed);

						(Ed as any).__celContentListened = false;
					} catch {}
				});
			}
		} catch {
			/* workbench events unavailable at install */
		}
	};

	AttachModelContent();

	// ---- onDidSaveTextDocument (workbench in-editor saves) ----
	// `ITextFileService` (exposed as `__CEL_SERVICES__.TextFile`) fires
	// `files.onDidSave` when the workbench saves a model (Cmd+S, save-all,
	// auto-save). The buffered save path (file:open / fd write / file:close)
	// never reaches Mountain's `$acceptModelSaved` notification - only the
	// unbuffered `file:writeFile` path fires it - so forward the save via
	// the existing `textFile:save` wire method (stat-only save hint;
	// `Model/TextfileSave.rs`).
	let SaveAttached = false;

	/**
	 * Attaches the `textFile:save` forwarder once `ITextFileService`'s save
	 * event is exposed. Idempotent for late `cel:services-ready`.
	 */
	const AttachSaveEvents = (): void => {
		if (
			SaveAttached ||
			SkyEditorOperationsAdapter.NativeExtensionHostOwns()
		)

			return;

		try {
			const TextFile = (GetServices() as any)?.TextFile;

			const OnDidSave = TextFile?.files?.onDidSave ?? TextFile?.onDidSave;

			if (typeof OnDidSave === "function") {
				SaveAttached = true;

				OnDidSave((E: any) => {
					try {
						const Resource = E?.model?.resource ?? E?.resource;

						const URI = Resource?.toString?.() ?? null;

						if (!URI) return;

						Invoke("MountainIPCInvoke", {
							method: "textFile:save",
							params: [
								{
									external: URI,
									fsPath: Resource?.fsPath,
									path: Resource?.path,
									versionId:
										E?.model?.textEditorModel?.getVersionId?.() ??
										undefined,
								},
							],
						}).catch(() => {});
					} catch {
						/* swallow */
					}
				});
			}
		} catch {
			/* ITextFileService absent at install */
		}
	};

	AttachSaveEvents();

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
	let DiffAttached = false;

	/**
	 * Attaches the diff-information forwarder
	 * (`sky:editor:diffInformationChanged`) once
	 * `IEditorService.onDidActiveEditorChange` is exposed. Idempotent.
	 */
	const AttachDiffEvents = (): void => {
		if (DiffAttached) return;

		try {
			const EditorService = (GetServices() as any)?.Editor;

			if (typeof EditorService?.onDidActiveEditorChange !== "function")

				return;

			DiffAttached = true;

			{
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
						const Control =
							EditorService.activeEditorPane?.getControl?.();

						// Diff widgets expose both `getOriginalEditor()` and
						// `getModifiedEditor()` plus `onDidUpdateDiff`.
						if (
							!Control ||
							typeof Control.onDidUpdateDiff !== "function" ||
							typeof Control.getModifiedEditor !== "function"
						) {
							return;
						}

						const ModifiedURI =
							Control.getModifiedEditor()

								?.getModel?.()

								?.uri?.toString?.() ?? null;

						const OriginalURI =
							Control.getOriginalEditor?.()

								?.getModel?.()

								?.uri?.toString?.() ?? null;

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
			/* IEditorService absent at install */
		}
	};

	AttachDiffEvents();

	// ---- onDidChangeVisibleTextEditors ----
	// Subscribe to IEditorService.onDidVisibleEditorsChange and forward
	// every change as a single Mountain IPC call. Mountain then fans out
	// to Cocoon as `$acceptVisibleEditorsChanged` so extensions hooking
	// `vscode.window.onDidChangeVisibleTextEditors` (linters, lazy code
	// lens, diagnostic clearers) react when the user opens / closes /
	// switches tabs. Without this, those subscribers never fire and
	// stale diagnostics accumulate against closed files.
	let VisibleEditorsAttached = false;

	/**
	 * Attaches visible-editor snapshot forwarding once
	 * `IEditorService.onDidVisibleEditorsChange` is exposed. Idempotent.
	 */
	const AttachVisibleEditorsEvents = (): void => {
		if (
			VisibleEditorsAttached ||
			SkyEditorOperationsAdapter.NativeExtensionHostOwns()
		)

			return;

		try {
			const EditorService = (GetServices() as any)?.Editor;

			if (typeof EditorService?.onDidVisibleEditorsChange !== "function")

				return;

			VisibleEditorsAttached = true;

			{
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

						const URIs: string[] = [];

						for (const Pane of Visible) {
							try {
								const URI =
									Pane?.getModel?.()?.uri?.toString?.() ??
									Pane?.input?.resource?.toString?.() ??
									Pane?.input?.editorInput?.resource?.toString?.();

								if (URI) URIs.push(URI);
							} catch {
								/* one pane failed, keep iterating */
							}
						}

						const Serialized = URIs.join("\n");

						if (Serialized === LastVisibleSerialized) return;

						LastVisibleSerialized = Serialized;

						Invoke("MountainIPCInvoke", {
							method: "sky:editor:visibleChanged",
							params: [{ uris: URIs }],
						}).catch(() => {});
					} catch {
						/* swallow - workbench may be tearing down */
					}
				});
			}
		} catch {
			/* IEditorService absent at install */
		}
	};

	AttachVisibleEditorsEvents();

	// ---- onDidChangeTabs / onDidChangeTabGroups ----
	// Tab-level events are produced by IEditorGroupsService when the user
	// opens, closes, moves, or pins a tab. The workbench fires
	// `onDidChangeActiveGroup` and `onDidAddGroup` / `onDidRemoveGroup` at
	// group granularity; tab-level changes per group come through each
	// group's own `onDidModelChange` event (the group model holds the
	// ordered editor list = tabs).
	let TabsAttached = false;

	/**
	 * Attaches tab/group snapshot forwarding once
	 * `IEditorGroupsService.onDidChangeActiveGroup` is exposed. Idempotent;
	 * per-group listeners are guarded by `__celTabsHooked` so a retry does not
	 * double-hook a group.
	 */
	const AttachTabEvents = (): void => {
		if (
			TabsAttached ||
			SkyEditorOperationsAdapter.NativeExtensionHostOwns()
		)

			return;

		try {
			const EditorGroups = (GetServices() as any)?.EditorGroups;

			if (typeof EditorGroups?.onDidChangeActiveGroup !== "function")

				return;

			TabsAttached = true;

			{
				// `FlushTabs` is bound to three group-level events plus every
				// per-group `onDidModelChange`. A single tab-click fires three to
				// four of these in close succession; without a snapshot dedupe
				// every click sends three identical `sky:editor:tabsChanged`
				// payloads to Mountain, which re-fans to Cocoon and re-runs every
				// extension's tab/diagnostic listener. Compare the serialised
				// snapshot to the last one we shipped and bail when they match.
				let LastTabsSerialized = "";

				/** Builds and sends the current tab-group snapshot if it differs from the last sent one. */
				const FlushTabsNow = () => {
					try {
						const Groups: any[] = EditorGroups.groups ?? [];

						const Snapshot = Groups.map((G, GroupIndex) => {
							const GroupID = G?.id ?? GroupIndex;

							const Tabs = (G?.editors ?? []).map(
								(E: any, TabIndex: number) => {
									let URI = "";

									try {
										URI =
											E?.resource?.toString?.() ??
											E?.editorInput?.resource?.toString?.() ??
											"";
									} catch {
										URI = "";
									}

									const EditorID =
										typeof E?.editorId === "string"
											? E.editorId
											: "";

									const TypeID =
										typeof E?.typeId === "string"
											? E.typeId
											: "";

									let IsActive = false;

									try {
										IsActive =
											typeof G?.isActive === "function"
												? !!G.isActive(E)

												: G?.activeEditor === E;
									} catch {
										IsActive = false;
									}

									let IsDirty = false;

									try {
										IsDirty =
											typeof E?.isDirty === "function"
												? !!E.isDirty()

												: false;
									} catch {
										IsDirty = false;
									}

									let IsPinned = false;

									try {
										IsPinned =
											typeof G?.isSticky === "function"
												? !!G.isSticky(TabIndex)

												: false;
									} catch {
										IsPinned = false;
									}

									let IsPreview = false;

									try {
										IsPreview =
											typeof G?.isPinned === "function"
												? !G.isPinned(TabIndex)

												: false;
									} catch {
										IsPreview = false;
									}

									let Label = "";

									try {
										Label =
											typeof E?.getName === "function"
												? E.getName()

												: (E?.name ?? "");
									} catch {
										Label = "";
									}

									return {
										id: `${GroupID}~${EditorID}-${TypeID}-${URI}`,
										input: DescribeTabInput(E, URI),
										isActive: IsActive,
										isDirty: IsDirty,
										isPinned: IsPinned,
										isPreview: IsPreview,
										label: Label,
										uri: URI,
									};
								},
							);

							return {
								id: GroupID,
								isActive:
									GroupID === EditorGroups.activeGroup?.id,
								tabs: Tabs,
								viewColumn:
									(typeof G?.index === "number"
										? G.index
										: GroupIndex) + 1,
							};
						});

						// Dedupe on the full snapshot so active-tab, dirty, pin,
						// preview, input-kind and view-column changes are not
						// swallowed; the SENT payload below is the untouched
						// snapshot.
						const Serialized = JSON.stringify(Snapshot);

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
				const TabsDebounce = CreateDebounce(
					SystemClock,

					FlushTabsNow,

					16,
				);

				const FlushTabs = (): void => {
					TabsDebounce.Trigger();
				};

				/** Converts an event subscription (IDisposable or cleanup function) into a disposer. */
				const AsDisposer = (Value: any): (() => void) | null => {
					if (typeof Value === "function") return Value;

					if (Value && typeof Value.dispose === "function") {
						return () => Value.dispose();
					}

					return null;
				};

				// The EditorGroups service lives for the page lifetime, but keep
				// its subscription disposables so they are not dropped.
				const ServiceDisposables: Array<() => void> = [];

				const TrackServiceDisposable = (Value: any): void => {
					const Dispose = AsDisposer(Value);

					if (Dispose) ServiceDisposables.push(Dispose);
				};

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
						const URI =
							MovedEditor?.resource?.toString?.() ??
							MovedEditor?.editorInput?.resource?.toString?.() ??
							null;

						if (!URI) return;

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
							params: [{ uri: URI, viewColumn: DestIdx + 1 }],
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

						const GroupDisposables: Array<() => void> = [];

						const TrackGroupDisposable = (Value: any): void => {
							const Dispose = AsDisposer(Value);

							if (Dispose) GroupDisposables.push(Dispose);
						};

						// Event subscriptions return an IDisposable. Discarding it
						// leaked the listener and made VS Code's GC-based tracker
						// warn `[LEAKED DISPOSABLE]`
						// (EditorGroupView.onDidModelChange) when a closed group was
						// collected.
						TrackGroupDisposable(G.onDidModelChange?.(FlushTabs));

						TrackGroupDisposable(
							G.onDidMoveEditor?.((E: any) => {
								NotifyViewColumnChange(
									E?.editor ?? null,

									E?.target ?? G,
								);
							}),
						);

						G.__celTabDisposers = GroupDisposables;
					} catch {
						/* swallow */
					}
				};

				/** Releases the per-group listeners when the group is removed. */
				const UnhookGroup = (G: any) => {
					try {
						const GroupDisposables = G?.__celTabDisposers;

						if (Array.isArray(GroupDisposables)) {
							for (const Dispose of GroupDisposables.splice(0)) {
								try {
									Dispose();
								} catch {}
							}
						}

						if (G) {
							G.__celTabsHooked = false;

							G.__celTabDisposers = undefined;
						}
					} catch {
						/* swallow */
					}
				};

				TrackServiceDisposable(
					EditorGroups.onDidChangeActiveGroup?.(FlushTabs),
				);

				TrackServiceDisposable(EditorGroups.onDidAddGroup?.(FlushTabs));

				TrackServiceDisposable(
					EditorGroups.onDidRemoveGroup?.((G: any) => {
						UnhookGroup(G);

						FlushTabs();
					}),
				);

				for (const G of EditorGroups.groups ?? []) HookGroup(G);

				TrackServiceDisposable(EditorGroups.onDidAddGroup?.(HookGroup));
			}
		} catch {
			/* IEditorGroupsService absent at install */
		}
	};

	AttachTabEvents();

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

		const URI = Payload?.uri;

		const R = Payload?.range;

		// Center
		const RevealType = Payload?.revealType ?? 1;

		if (!URI || !R) return;

		const Editors: any[] = CodeEditorService.listCodeEditors?.() ?? [];

		let Matched = false;

		for (const Ed of Editors) {
			try {
				const EdURI = Ed?.getModel?.()?.uri?.toString?.();

				// Full-URI equality only - suffix matching scrolled
				// unrelated editors that merely share a basename.
				if (EdURI !== URI) continue;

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
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`[SkyBridge] editor/revealRange: no editor matches ${URI}`,

				{
					Source: "InstallEditorOperations.ts:2146",
					Tag: "sky-bridge",
				},
			);
		}
	});

	// ===== Editor insets, data channels and link presentation =====
	//
	// Contract:
	// - Inset state mirror: handles `sky://editor/inset-created`,
	//   `sky://editor/inset-disposed`, `sky://editor/inset-message`,
	//   `sky://editor/inset-set-html` and `sky://editor/inset-set-options`
	//   emitted by Mountain's `MainThreadEditors`. Keeps a per-handle record
	//   (`editorId`, `uri`, `line`, `height`, `html`, `options`, `messages`)
	//   and fans out `cel:editor:inset-*` DOM events. A
	//   `cel:editor:inset-from-webview` DOM event `{ handle, message }` is
	//   relayed to Cocoon as `ExtHostEditorInsets$onDidReceiveMessage` with
	//   `{ shape: "ExtHostEditorInsets", handle, message }` so the bare and
	//   canonical reverse routes both resolve the inset callback.
	// - Inset paint: when `__CEL_SERVICES__.WebviewService` (alias `Webview`)
	//   and a matching code editor are exposed, the record is painted as a
	//   real editor view zone (`changeViewZones` -> `addZone` with
	//   `afterLineNumber = line`, `afterColumn = 1`, `heightInLines = height`
	//   and `zIndex = 10`) hosting an `IWebviewElement` from
	//   `createWebviewElement`; `setHtml`, `contentOptions` and `postMessage`
	//   are applied to it, its `onMessage` is relayed to
	//   `ExtHostEditorInsets$onDidReceiveMessage`, and dispose/close removes
	//   the zone and disposes the webview. A `cel:services-ready` pass repaints
	//   records created before the services or editor were available.
	// - When an inset's host editor is closed (`Editor.onDidCloseEditor` or
	//   `EditorGroups.onDidCloseEditor`, when exposed), the bridge sends
	//   `ExtHostEditorInsets$onDidDispose` for every inset bound to that
	//   editor's URI/editor id, matching vanilla `MainThreadEditorInsets`'s
	//   remove() path; the ext host then calls `$disposeEditorInset` back.
	// - Data channels: when `__CEL_SERVICES__.DataChannelService` (alias
	//   `DataChannel`) is exposed, `onDidSendData` is relayed to Cocoon as
	//   `ExtHostDataChannels$onDidReceiveData({ channelId, data })`; a
	//   `cel:data-channel:send` DOM event with `{ channelId, data }` is relayed
	//   the same way.
	// - Link presentation: when `__CEL_SERVICES__.LinkPresentationService`
	//   (alias `LinkPresentation`) is exposed, its current
	//   `linkPresentationRules` are sent as
	//   `ExtHostDataChannels$acceptLinkPresentationRules({ rules: [{ id,
	//   source, flags, kind }] })` on install and whenever
	//   `onDidChangeLinkPresentationRules` fires.
	//
	// Limits:
	// - Paint is best-effort: without an exposed `IWebviewService`, without a
	//   matching live code editor (by editor id or URI), or without a DOM
	//   `document`, the record stays a state/DOM-event mirror and no iframe is
	//   shown. The editor lookup uses the id before the first comma and full
	//   URI equality (URI-only fallback when the id differs).
	// - The extension id is passed as the serialized `{ value, _lower }`
	//   object; the inset options are revived from the ext-host
	//   `enableScripts`/`enableForms`/`enableCommandUris`/`localResourceRoots`/
	//   `portMapping` shape into `WebviewContentOptions`.
	// - Link-presentation watchers/providers are not painted by a Sky UI;
	//   only the provider rules are published and the services stay exposed
	//   for a future consumer.
	// - A service that is not exposed at install is retried once on the next
	//   `cel:services-ready` event; a missing DOM `window` disables the
	//   listeners but not the Cocoon relays.
	//
	// State machine: InsetCreated -> HTML/OptionsUpdated -> MessageRelayed ->
	// Disposed; DataChannelIdle -> DataSent -> ExtHostNotified;
	// LinkRulesLoaded -> RulesPublished.

	/** Dispatches one custom DOM event when a window is available. */
	const DispatchEditorDOM = (Name: string, Detail: unknown): void => {
		try {
			if (typeof window !== "undefined" && window.dispatchEvent) {
				window.dispatchEvent(new CustomEvent(Name, { detail: Detail }));
			}
		} catch {
			/* swallow - never break the bridge */
		}
	};

	/** Sends one `cocoon:notify` through Mountain's generic reverse bridge. */
	const NotifyCocoon = (Method: string, Payload: unknown): void => {
		try {
			Invoke("MountainIPCInvoke", {
				method: Channel.CocoonNotify,
				params: [Method, Payload],
			}).catch(() => {});
		} catch {
			/* swallow - reverse bridge may be unavailable */
		}
	};

	/** Revives one serialized URI component through the exposed URI service. */
	const ReviveInsetURI = (Value: any): any =>
		ReviveURIOrValue(Value, GetServices());

	/** Translates ext-host webview options into the workbench `contentOptions` shape. */
	const ReviveInsetContentOptions = (Options: any): any => {
		const Source = Options && typeof Options === "object" ? Options : {};

		return {
			allowForms: Source.enableForms ?? Source.allowForms,

			allowScripts: Source.enableScripts ?? Source.allowScripts,

			enableCommandUris: Source.enableCommandUris,

			forwardUntrustedKeypressEvents: true,

			localResourceRoots: Array.isArray(Source.localResourceRoots)

				? Source.localResourceRoots.map(ReviveInsetURI)

				: undefined,

			portMapping: Source.portMapping,
		};
	};

	/** Normalizes an extension identifier into the workbench `ExtensionIdentifier` shape. */
	const NormalizeInsetExtensionID = (Value: any): any => {
		if (Value && typeof Value === "object") return Value;

		const Text = String(Value ?? "");

		return { _lower: Text.toLowerCase(), value: Text };
	};

	/** Finds the live workbench code editor hosting an inset. */
	const FindInsetEditor = (EditorID: string, URI: any): any => {
		const Services = GetServices() as any;

		const Editors: any[] =
			Services?.CodeEditorService?.listCodeEditors?.() ??
			Services?.CodeEditor?.listCodeEditors?.() ??
			[];

		const WantedID = String(EditorID ?? "").split(",")[0];

		const WantedURI = ReviveInsetURI(URI);

		const Wanted = String(
			WantedURI?.toString?.() ?? URI?.external ?? URI?.path ?? URI ?? "",
		);

		let ByURI: any;

		for (const Candidate of Editors) {
			try {
				if (
					typeof Candidate?.getId !== "function" ||
					typeof Candidate?.getModel !== "function"
				) {
					continue;
				}

				const CandidateID = String(Candidate.getId()).split(",")[0];

				const CandidateURI = String(
					Candidate.getModel()?.uri?.toString?.() ?? "",
				);

				if (
					WantedID &&
					CandidateID === WantedID &&
					(!Wanted || CandidateURI === Wanted)
				) {
					return Candidate;
				}

				if (!ByURI && Wanted && CandidateURI === Wanted) {
					ByURI = Candidate;
				}
			} catch {
				/* skip a broken editor */
			}
		}

		return ByURI;
	};

	/** Per-handle inset mirror. */
	const InsetRecords = new Map<string, any>();

	/** Paints one inset record as an editor view zone + webview element. */
	const PaintInset = (Record: any): void => {
		if (!Record || Record.painted) return;

		try {
			if (typeof document === "undefined") return;

			const Services = GetServices() as any;

			const WebviewService =
				Services?.WebviewService ?? Services?.Webview;

			if (
				!WebviewService ||
				typeof WebviewService.createWebviewElement !== "function"
			) {
				return;
			}

			const Editor = FindInsetEditor(Record.editorId, Record.uri);

			if (!Editor || typeof Editor.changeViewZones !== "function") {
				return;
			}

			const ExtensionID = Record.extensionId;

			const Webview = WebviewService.createWebviewElement({
				contentOptions: ReviveInsetContentOptions(Record.options),

				extension: ExtensionID
					? {
							id: NormalizeInsetExtensionID(ExtensionID),

							location: ReviveInsetURI(Record.extensionLocation),
						}

					: undefined,

				options: { enableFindWidget: false },

				title: undefined,
			});

			if (!Webview) return;

			const DomNode = document.createElement("div");

			DomNode.style.zIndex = "10";

			const Line = Number(Record.line);

			const Height = Number(Record.height);

			const Zone: any = {
				afterColumn: 1,

				afterLineNumber: Number.isFinite(Line) && Line > 0 ? Line : 1,

				domNode: DomNode,

				heightInLines:
					Number.isFinite(Height) && Height > 0 ? Height : 1,
			};

			let ZoneID: string | undefined;

			try {
				Editor.changeViewZones((Accessor: any) => {
					ZoneID = Accessor.addZone(Zone);
				});
			} catch {
				try {
					Webview.dispose?.();
				} catch {
					/* best-effort cleanup */
				}

				return;
			}

			Record.editor = Editor;

			Record.zoneID = ZoneID;

			Record.webview = Webview;

			try {
				Webview.mountTo?.(
					DomNode,

					Editor.getDomNode?.()?.ownerDocument?.defaultView ?? window,
				);
			} catch {
				/* mount failure leaves the zone empty; state still mirrors */
			}

			if (Record.html) {
				try {
					Webview.setHtml?.(String(Record.html));
				} catch {
					/* html failure is non-fatal */
				}
			}

			try {
				Record.messageListener = Webview.onMessage?.((Event: any) => {
					const Message = Event?.message;

					NotifyCocoon(
						"ExtHostEditorInsets$onDidReceiveMessage",

						{
							handle: Record.handle,

							message: Message,

							shape: "ExtHostEditorInsets",
						},
					);

					DispatchEditorDOM("cel:editor:inset-message", {
						handle: Record.handle,

						message: Message,
					});
				});
			} catch {
				/* onMessage not available */
			}

			Record.painted = true;
		} catch {
			/* painting is best-effort; the state mirror and DOM events stay */
		}
	};

	/** Removes the painted view zone and disposes the inset webview. */
	const DisposeInsetPaint = (Record: any): void => {
		if (!Record) return;

		try {
			Record.messageListener?.dispose?.();
		} catch {
			/* listener already disposed */
		}

		try {
			Record.webview?.dispose?.();
		} catch {
			/* webview already disposed */
		}

		try {
			if (
				Record.zoneID !== undefined &&
				Record.editor &&
				typeof Record.editor.changeViewZones === "function"
			) {
				Record.editor.changeViewZones((Accessor: any) => {
					Accessor.removeZone?.(Record.zoneID);
				});
			}
		} catch {
			/* editor may already be disposed */
		}

		Record.editor = undefined;

		Record.messageListener = undefined;

		Record.painted = false;

		Record.webview = undefined;

		Record.zoneID = undefined;
	};

	/** Handles `sky://editor/inset-created`. */
	await Register("sky://editor/inset-created", (Payload: any) => {
		const Handle = String(Payload?.handle ?? "");

		if (!Handle) return;

		const Record = {
			editorId: String(Payload?.editorId ?? ""),
			extensionId: Payload?.extensionId,
			extensionLocation: Payload?.extensionLocation,
			handle: Handle,
			height: Payload?.height,
			html: Payload?.html ?? "",
			line: Payload?.line,
			messages: [],
			options: Payload?.options,
			uri: Payload?.uri,
		};

		InsetRecords.set(Handle, Record);

		PaintInset(Record);

		DispatchEditorDOM("cel:editor:inset-created", Payload);
	});

	/** Handles `sky://editor/inset-disposed`. */
	await Register("sky://editor/inset-disposed", (Payload: any) => {
		const Handle = String(Payload?.handle ?? "");

		if (Handle) {
			const Record = InsetRecords.get(Handle);

			DisposeInsetPaint(Record);

			InsetRecords.delete(Handle);
		}

		DispatchEditorDOM("cel:editor:inset-disposed", Payload);
	});

	/** Handles `sky://editor/inset-message`. */
	await Register("sky://editor/inset-message", (Payload: any) => {
		const Handle = String(Payload?.handle ?? "");

		const Record = InsetRecords.get(Handle);

		if (Record && Array.isArray(Record.messages)) {
			Record.messages.push(Payload?.message);
		}

		try {
			Record?.webview?.postMessage?.(Payload?.message);
		} catch {
			/* webview may be unavailable or disposed */
		}

		DispatchEditorDOM("cel:editor:inset-message", Payload);
	});

	/** Handles `sky://editor/inset-set-html`. */
	await Register("sky://editor/inset-set-html", (Payload: any) => {
		const Handle = String(Payload?.handle ?? "");

		const Record = InsetRecords.get(Handle);

		if (Record) {
			Record.html = Payload?.html ?? "";

			try {
				Record.webview?.setHtml?.(String(Record.html));
			} catch {
				/* webview may be unavailable or disposed */
			}
		}

		DispatchEditorDOM("cel:editor:inset-set-html", Payload);
	});

	/** Handles `sky://editor/inset-set-options`. */
	await Register("sky://editor/inset-set-options", (Payload: any) => {
		const Handle = String(Payload?.handle ?? "");

		const Record = InsetRecords.get(Handle);

		if (Record) {
			Record.options = Payload?.options;

			try {
				if (Record.webview) {
					Record.webview.contentOptions = ReviveInsetContentOptions(
						Record.options,
					);
				}
			} catch {
				/* webview may be unavailable or disposed */
			}
		}

		DispatchEditorDOM("cel:editor:inset-set-options", Payload);
	});

	// A service that was absent when the inset arrived (or an editor that was
	// not yet created) gets one repaint pass when the accessor publishes its
	// services.
	OnServicesReady(
		() => {
			for (const Record of InsetRecords.values()) PaintInset(Record);
		},

		{ Once: false },
	);

	// A Sky-side inset webview (or test harness) posts a message back to the
	// extension host through this DOM event. The `shape` marker keeps the bare
	// `$onDidReceiveMessage` route on the inset path.
	if (typeof window !== "undefined" && window.addEventListener) {
		window.addEventListener(
			"cel:editor:inset-from-webview",

			(Event: any) => {
				const Detail = Event?.detail ?? {};

				const Handle = String(Detail?.handle ?? "");

				if (!Handle) return;

				NotifyCocoon("ExtHostEditorInsets$onDidReceiveMessage", {
					handle: Handle,
					message: Detail?.message,
					shape: "ExtHostEditorInsets",
				});
			},
		);
	}

	// Notify the ext host when the editor hosting an inset goes away. Vanilla
	// MainThreadEditorInsets calls `$onDidDispose(handle)` on model change /
	// editor dispose; the ext host's `inset.dispose()` then calls
	// `$disposeEditorInset(handle)` back to Mountain.
	/** Notifies the ext host when the editor hosting an inset is closed. */
	const CloseInsetForEditor = (Closed: any): void => {
		const Editor = Closed?.editor ?? Closed;

		const EditorID = String(Editor?.getId?.() ?? Editor?.id ?? "").split(
			",",
		)[0];

		const URI = String(
			Editor?.resource?.toString?.() ??
				Editor?.editorInput?.resource?.toString?.() ??
				Closed?.resource?.toString?.() ??
				"",
		);

		for (const [Handle, Record] of InsetRecords) {
			const RecordID = String(Record?.editorId ?? "").split(",")[0];

			const RecordURI = String(
				Record?.uri?.toString?.() ??
					Record?.uri?.external ??
					Record?.uri?.path ??
					Record?.uri ??
					"",
			);

			const Matches =
				(EditorID && RecordID && EditorID === RecordID) ||
				(URI && RecordURI && URI === RecordURI);

			if (!Matches) continue;

			DisposeInsetPaint(Record);

			InsetRecords.delete(Handle);

			NotifyCocoon("ExtHostEditorInsets$onDidDispose", {
				handle: Handle,
				shape: "ExtHostEditorInsets",
			});

			DispatchEditorDOM("cel:editor:inset-disposed", {
				handle: Handle,
			});
		}
	};

	let InsetEditorCloseAttached = false;

	let InsetGroupCloseAttached = false;

	/**
	 * Attaches the inset editor-close forwarders once the workbench editor /
	 * group services expose `onDidCloseEditor`. Idempotent per service so a
	 * late `cel:services-ready` attaches whichever one was missing.
	 */
	const AttachInsetCloseEvents = (): void => {
		try {
			const Services = GetServices() as any;

			if (
				!InsetEditorCloseAttached &&
				typeof Services?.Editor?.onDidCloseEditor === "function"
			) {
				InsetEditorCloseAttached = true;

				Services.Editor.onDidCloseEditor(CloseInsetForEditor);
			}

			if (
				!InsetGroupCloseAttached &&
				typeof Services?.EditorGroups?.onDidCloseEditor === "function"
			) {
				InsetGroupCloseAttached = true;

				Services.EditorGroups.onDidCloseEditor(CloseInsetForEditor);
			}
		} catch {
			/* editor close events unavailable */
		}
	};

	AttachInsetCloseEvents();

	// ---- Data channels and link-presentation rules ----
	let DataChannelAttached = false;

	/** Attaches the data-channel and link-presentation relays once services exist. */
	const AttachDataChannelServices = (): void => {
		if (DataChannelAttached) return;

		const Services = GetServices() as any;

		const DataChannelService =
			Services?.DataChannelService ?? Services?.DataChannel;

		const LinkPresentationService =
			Services?.LinkPresentationService ?? Services?.LinkPresentation;

		if (!DataChannelService && !LinkPresentationService) return;

		DataChannelAttached = true;

		try {
			DataChannelService?.onDidSendData?.((Event: any) => {
				NotifyCocoon("ExtHostDataChannels$onDidReceiveData", {
					channelId: Event?.channelId ?? Event?.channel,
					data: Event?.data,
				});

				DispatchEditorDOM("cel:data-channel:received", Event);
			});
		} catch {
			/* onDidSendData not available */
		}

		try {
			const PublishRules = (): void => {
				const Rules = (
					LinkPresentationService?.linkPresentationRules ?? []
				).map((Rule: any) => ({
					flags: Rule?.uriPattern?.flags ?? Rule?.flags ?? "",
					id: Rule?.id,
					kind: Rule?.kind,
					source: Rule?.uriPattern?.source ?? Rule?.source ?? "",
				}));

				NotifyCocoon(
					"ExtHostDataChannels$acceptLinkPresentationRules",

					{ rules: Rules },
				);
			};

			PublishRules();

			LinkPresentationService?.onDidChangeLinkPresentationRules?.(
				PublishRules,
			);
		} catch {
			/* link presentation rules not available */
		}
	};

	AttachDataChannelServices();

	OnServicesReady(
		() => {
			AttachDataChannelServices();
		},

		{ Once: false },
	);

	if (typeof window !== "undefined" && window.addEventListener) {
		window.addEventListener("cel:data-channel:send", (Event: any) => {
			const Detail = Event?.detail ?? {};

			const ChannelID = String(
				Detail?.channelId ?? Detail?.channel ?? "",
			);

			if (!ChannelID) return;

			NotifyCocoon("ExtHostDataChannels$onDidReceiveData", {
				channelId: ChannelID,
				data: Detail?.data,
			});
		});
	}

	// ===== Extension-initiated tab/group close =====
	//
	// Contract:
	// - `SkyEvent.EditorTabClose` (`sky://editor/tab-close`) payload
	//   `{ preserveFocus, tabIDs, tabs: [{ id, groupId, index, uri }] }` is
	//   emitted by Mountain's `MainThreadEditors` `closeTab`. Each requested
	//   tab is resolved against `__CEL_SERVICES__.EditorGroups`
	//   (`IEditorGroupsService`) and closed through the workbench tab close
	//   service: `group.closeEditors([editor], { preserveFocus })`, falling
	//   back to `IEditorService.closeEditors`/`closeEditor` when the group has
	//   no close service. Tab lookup recomputes Sky's stable id
	//   `<groupId>~<editorId>-<typeId>-<uri>` (the id `FlushTabsNow` sends)
	//   and falls back to the payload's `groupId`+`index` and full `uri`
	//   equality.
	// - `SkyEvent.EditorTabGroupClose` (`sky://editor/tab-group-close`) payload
	//   `{ preserveFocus, groupIDs, groups: [{ id, index }] }` is emitted by
	//   `closeGroup`. Each group is resolved by id (string/number equal) and
	//   every tab is closed through `group.closeAllEditors()` (fallback
	//   `group.closeEditors(group.editors, { preserveFocus })`); when the group
	//   is empty afterwards and still present, `EditorGroups.removeGroup(group)`
	//   drops it (the workbench keeps the last root group). `preserveFocus`
	//   only reaches the tab-close fallback because `closeAllEditors` and
	//   `removeGroup` take no focus option (vanilla `$closeGroup` ignores it
	//   too).
	// - State machine: TabClosed (workbench close request issued) ->
	//   GroupClosed (empty group removed) -> Notified (Sky's
	//   `sky:editor:tabsChanged` snapshot diff reaches Cocoon as
	//   `$acceptTabOperation` close / `$acceptTabsChanged` resync).
	//
	// Limits:
	// - Close is best-effort and not awaited: without an exposed
	//   `EditorGroups` (or `Editor`) service, or without a matching tab/group,
	//   the intent is dropped and the next `sky:editor:tabsChanged` snapshot
	//   restores Mountain's mirror (a closed tab re-opens). Dirty-editor
	//   confirmation may veto the close; the snapshot then re-opens the tab.
	//   Promise rejections are swallowed.
	// - Only the main workbench editor part's groups are visible through
	//   `EditorGroups.groups`; auxiliary/modal parts are not resolved.

	/** Reads the live `IEditorGroupsService` from the service bag. */
	const ResolveEditorGroups = (): any =>
		(GetServices() as any)?.EditorGroups ?? null;

	/** Lists the live workbench editor groups. */
	const ListEditorGroups = (EditorGroups: any): any[] =>
		Array.isArray(EditorGroups?.groups) ? EditorGroups.groups : [];

	/** Reads the resource string of one workbench editor input. */
	const EditorResourceString = (Editor: any): string => {
		try {
			return (
				Editor?.resource?.toString?.() ??
				Editor?.editorInput?.resource?.toString?.() ??
				""
			);
		} catch {
			return "";
		}
	};

	/** Recomputes Sky's stable tab id for one group/editor pair. */
	const ComputeTabID = (
		Group: any,

		GroupIndex: number,

		Editor: any,
	): string => {
		const GroupID = Group?.id ?? GroupIndex;

		const EditorID =
			typeof Editor?.editorId === "string" ? Editor.editorId : "";

		const TypeID = typeof Editor?.typeId === "string" ? Editor.typeId : "";

		return `${GroupID}~${EditorID}-${TypeID}-${EditorResourceString(Editor)}`;
	};

	/** Finds a workbench group by id (string/number equal). */
	const FindEditorGroup = (
		EditorGroups: any,

		GroupID: any,
	): { Group: any; Index: number } | null => {
		const Groups = ListEditorGroups(EditorGroups);

		const Wanted = String(GroupID ?? "");

		for (let Index = 0; Index < Groups.length; Index += 1) {
			if (String(Groups[Index]?.id ?? Index) === Wanted) {
				return { Group: Groups[Index], Index };
			}
		}

		try {
			if (typeof EditorGroups?.getGroup === "function") {
				const Numeric = Number(Wanted);

				const Group = Number.isFinite(Numeric)

					? EditorGroups.getGroup(Numeric)

					: undefined;

				if (Group) {
					const Index = Groups.indexOf(Group);

					return { Group, Index: Index >= 0 ? Index : 0 };
				}
			}
		} catch {
			/* getGroup may reject an unknown identifier */
		}

		return null;
	};

	/** Finds the workbench tab addressed by a stable id or payload hint. */
	const FindEditorTab = (
		EditorGroups: any,

		TabID: string,

		Hint: any,
	): { Group: any; Editor: any } | null => {
		const Groups = ListEditorGroups(EditorGroups);

		// 1. Recompute the stable id exactly as `FlushTabsNow` builds it.
		for (let Index = 0; Index < Groups.length; Index += 1) {
			const Group = Groups[Index];

			const Editors = Array.isArray(Group?.editors) ? Group.editors : [];

			for (const Editor of Editors) {
				if (ComputeTabID(Group, Index, Editor) === TabID) {
					return { Editor, Group };
				}
			}
		}

		// 2. Fall back to the payload's group/index and URI.
		const Found = Hint ? FindEditorGroup(EditorGroups, Hint.groupId) : null;

		if (Found) {
			const Editors = Array.isArray(Found.Group?.editors)

				? Found.Group.editors
				: [];

			const Index = typeof Hint?.index === "number" ? Hint.index : -1;

			const ByIndex =
				Index >= 0 && Index < Editors.length
					? Editors[Index]
					: undefined;

			if (
				ByIndex &&
				(!Hint?.uri || EditorResourceString(ByIndex) === Hint.uri)
			) {
				return { Editor: ByIndex, Group: Found.Group };
			}

			if (Hint?.uri) {
				for (const Editor of Editors) {
					if (EditorResourceString(Editor) === Hint.uri) {
						return { Editor, Group: Found.Group };
					}
				}
			}
		}

		// 3. URI-only match across groups (last resort).
		if (Hint?.uri) {
			for (const Group of Groups) {
				const Editors = Array.isArray(Group?.editors)

					? Group.editors
					: [];

				for (const Editor of Editors) {
					if (EditorResourceString(Editor) === Hint.uri) {
						return { Editor, Group };
					}
				}
			}
		}

		return null;
	};

	/** Requests the workbench close of the given editors in one group. */
	const RequestCloseEditors = (
		Group: any,

		Editors: any[],

		PreserveFocus: boolean,
	): Promise<unknown> | undefined => {
		if (!Group || !Editors.length) return undefined;

		const Options = { preserveFocus: PreserveFocus };

		try {
			if (typeof Group.closeEditors === "function") {
				return Promise.resolve(
					Group.closeEditors(Editors, Options),
				).catch(() => {});
			}
		} catch {
			/* fall through to the editor service */
		}

		try {
			const Services = GetServices() as any;

			const EditorService = Services?.Editor ?? Services?.EditorService;

			if (typeof EditorService?.closeEditors === "function") {
				return Promise.resolve(
					EditorService.closeEditors(
						Editors.map((Editor) => ({
							editor: Editor,
							groupId: Group.id,
						})),

						Options,
					),
				).catch(() => {});
			}

			if (typeof EditorService?.closeEditor === "function") {
				return Promise.all(
					Editors.map((Editor) =>
						Promise.resolve(
							EditorService.closeEditor(
								{ editor: Editor, groupId: Group.id },

								Options,
							),
						).catch(() => {}),
					),
				);
			}
		} catch {
			/* editor service unavailable */
		}

		try {
			if (typeof Group.closeEditor === "function") {
				return Promise.all(
					Editors.map((Editor) =>
						Promise.resolve(
							Group.closeEditor(Editor, Options),
						).catch(() => {}),
					),
				);
			}
		} catch {
			/* no close service exposed */
		}

		return undefined;
	};

	/** Requests closing every editor of one group and removing the empty group. */
	const RequestCloseGroup = (
		EditorGroups: any,

		Group: any,

		PreserveFocus: boolean,
	): void => {
		if (!Group) return;

		/** Drops the group when it is empty and still present. */
		const RemoveIfEmpty = (): void => {
			try {
				const Count =
					typeof Group.count === "number"
						? Group.count
						: Array.isArray(Group.editors)

							? Group.editors.length
							: -1;

				if (Count !== 0) return;

				const Still =
					typeof EditorGroups?.getGroup === "function"
						? EditorGroups.getGroup(Group.id)

						: Group;

				if (Still && typeof EditorGroups?.removeGroup === "function") {
					EditorGroups.removeGroup(Group);
				}
			} catch {
				/* group already gone or not removable (last root group) */
			}
		};

		try {
			if (typeof Group.closeAllEditors === "function") {
				void Promise.resolve(Group.closeAllEditors())
					.then(RemoveIfEmpty)
					.catch(() => {});

				return;
			}
		} catch {
			/* fall through */
		}

		const Editors = Array.isArray(Group.editors) ? [...Group.editors] : [];

		if (!Editors.length) {
			RemoveIfEmpty();

			return;
		}

		const Closed = RequestCloseEditors(Group, Editors, PreserveFocus);

		if (Closed) void Closed.then(RemoveIfEmpty);
	};

	await Register("sky://editor/tab-close", (Payload: any) => {
		try {
			const EditorGroups = ResolveEditorGroups();

			if (!EditorGroups) return;

			const TabIDs: string[] = Array.isArray(Payload?.tabIDs)

				? Payload.tabIDs.map((ID: any) => String(ID ?? ""))

				: [];

			const Hints: any[] = Array.isArray(Payload?.tabs)

				? Payload.tabs
				: [];

			const HintByID = new Map<string, any>();

			for (const Hint of Hints) {
				if (Hint?.id !== undefined && Hint?.id !== null) {
					HintByID.set(String(Hint.id), Hint);
				}
			}

			const Requested = TabIDs.length ? TabIDs : [...HintByID.keys()];

			const PreserveFocus = Payload?.preserveFocus === true;

			// Group the resolved editors per group so one `closeEditors` call
			// closes every requested tab of that group.
			const PerGroup = new Map<any, any[]>();

			const Seen = new Set<string>();

			for (const ID of Requested) {
				if (!ID || Seen.has(ID)) continue;

				Seen.add(ID);

				const Found = FindEditorTab(
					EditorGroups,

					ID,

					HintByID.get(ID) ?? null,
				);

				if (!Found) continue;

				const Existing = PerGroup.get(Found.Group);

				if (Existing) {
					if (!Existing.includes(Found.Editor)) {
						Existing.push(Found.Editor);
					}
				} else {
					PerGroup.set(Found.Group, [Found.Editor]);
				}
			}

			for (const [Group, Editors] of PerGroup) {
				RequestCloseEditors(Group, Editors, PreserveFocus);
			}
		} catch {
			/* best-effort: the snapshot keeps the mirror coherent */
		}
	});

	await Register("sky://editor/tab-group-close", (Payload: any) => {
		try {
			const EditorGroups = ResolveEditorGroups();

			if (!EditorGroups) return;

			const GroupIDs: string[] = Array.isArray(Payload?.groupIDs)

				? Payload.groupIDs.map((ID: any) => String(ID ?? ""))

				: [];

			const Hints: any[] = Array.isArray(Payload?.groups)

				? Payload.groups
				: [];

			const HintByID = new Map<string, any>();

			for (const Hint of Hints) {
				if (Hint?.id !== undefined && Hint?.id !== null) {
					HintByID.set(String(Hint.id), Hint);
				}
			}

			const Requested = GroupIDs.length ? GroupIDs : [...HintByID.keys()];

			const PreserveFocus = Payload?.preserveFocus === true;

			const Seen = new Set<string>();

			for (const ID of Requested) {
				if (!ID || Seen.has(ID)) continue;

				Seen.add(ID);

				const Found = FindEditorGroup(EditorGroups, ID);

				if (!Found) continue;

				RequestCloseGroup(EditorGroups, Found.Group, PreserveFocus);
			}
		} catch {
			/* best-effort: the snapshot keeps the mirror coherent */
		}
	});

	// ---- Late workbench-service wiring retry ----
	// Workbench services can appear after install: the accessor publishes its
	// bag on `cel:services-ready`. Re-run every idempotent attach section so
	// save, active-editor, model-content, diff, visible-editor, tab/group and
	// inset-close listeners attach when the services arrive late. Each section
	// guards itself, so services present at install are never double-subscribed.
	OnServicesReady(
		() => {
			AttachCodeEditorEvents();

			AttachModelContent();

			AttachSaveEvents();

			AttachDiffEvents();

			AttachVisibleEditorsEvents();

			AttachTabEvents();

			AttachInsetCloseEvents();
		},

		{ Once: false },
	);
};
