// Shared service-bag and UI-request shapes for the Sky bridge modules.
//
// One global declaration so every `Install*.ts` file reads the same
// `__CEL_SERVICES__` bag without each redeclaring it.

interface CelServicesProbe {
	/** Any other exposed service. */
	[key: string]: unknown;

	Notification?: {
		notify?: (Options: unknown) => void;

		error?: (Message: string) => void;

		warn?: (Message: string) => void;

		info?: (Message: string) => void;
	};

	QuickInput?: {
		createInputBox?: () => InputBoxLike;

		createQuickPick?: () => QuickPickLike;
	};

	QuickInputService?: CelServicesProbe["QuickInput"];

	Progress?: {
		withProgress?: (
			Options: { location: number; title: string; cancellable?: boolean },

			Task: (Report: {
				report(Value: { message?: string; increment?: number }): void;
			}) => Promise<void>,

			OnCancel?: () => void,
		) => unknown;
	};

	ProgressService?: CelServicesProbe["Progress"];

	Terminal?: {
		onDidChangeActiveInstance?: (
			Callback: (Instance: { instanceId?: number } | undefined) => void,
		) => unknown;
	};

	/** `ITerminalLinkProviderService` from `vs/workbench/contrib/terminalContrib/links/browser/links.js`. */
	TerminalLinkProvider?: CelTerminalLinkProviderServiceLike;

	TerminalLinkProviderService?: CelTerminalLinkProviderServiceLike;

	/** `ITerminalCompletionService` from `vs/workbench/contrib/terminalContrib/suggest/browser/terminalCompletionService.js`. */
	TerminalCompletion?: CelTerminalCompletionServiceLike;

	TerminalCompletionService?: CelTerminalCompletionServiceLike;

	/** `ITerminalQuickFixService` from `vs/workbench/contrib/terminalContrib/quickFix/browser/quickFix.js`. */
	TerminalQuickFix?: CelTerminalQuickFixServiceLike;

	TerminalQuickFixService?: CelTerminalQuickFixServiceLike;

	/** `ITerminalProfileService` from `vs/workbench/contrib/terminal/common/terminal.js`. */
	TerminalProfile?: CelTerminalProfileServiceLike;

	TerminalProfileService?: CelTerminalProfileServiceLike;

	Statusbar?: CelStatusbarServiceLike;

	Commands?: CelCommandServiceLike;

	CommandService?: CelCommandServiceLike;

	CommandRegistry?: CelCommandRegistryLike;

	Search?: CelSearchServiceLike;

	Views?: CelViewsServiceLike;

	ViewsService?: CelViewsServiceLike;

	TreeViewByViewId?: (ViewId: string) => CelTreeViewLike | null;

	URI?: CelURICtorLike;

	Output?: CelOutputServiceLike;

	OutputService?: CelOutputServiceLike;

	OutputChannelRegistry?: CelOutputChannelRegistryLike;

	Decorations?: CelDecorationsServiceLike;

	DecorationsService?: CelDecorationsServiceLike;

	Editor?: CelEditorServiceLike;

	EditorService?: CelEditorServiceLike;

	/** `IEditorGroupsService`: live editor groups; Sky closes tabs/groups through it. */
	EditorGroups?: CelEditorGroupsServiceLike;

	Models?: Record<string, unknown>;

	/** `INotebookService` from `vs/workbench/contrib/notebook/common/notebookService.js`. */
	Notebook?: CelNotebookServiceLike;

	NotebookService?: CelNotebookServiceLike;

	/** `INotebookEditorService` from `vs/workbench/contrib/notebook/browser/services/notebookEditorService.js`. */
	NotebookEditor?: CelNotebookEditorServiceLike;

	NotebookEditorService?: CelNotebookEditorServiceLike;

	/** `INotebookEditorModelResolverService` from `vs/workbench/contrib/notebook/common/notebookEditorModelResolverService.js`. */
	NotebookModelResolver?: CelNotebookEditorModelResolverServiceLike;

	NotebookEditorModelResolverService?: CelNotebookEditorModelResolverServiceLike;

	/** `INotebookRendererMessagingService` from `vs/workbench/contrib/notebook/common/notebookRendererMessagingService.js`. */
	NotebookRendererMessaging?: CelNotebookRendererMessagingServiceLike;

	NotebookRendererMessagingService?: CelNotebookRendererMessagingServiceLike;

	/** `INotebookKernelService` from `vs/workbench/contrib/notebook/common/notebookKernelService.js`. */
	NotebookKernel?: CelNotebookKernelServiceLike;

	NotebookKernelService?: CelNotebookKernelServiceLike;

	BulkEdit?: Record<string, unknown>;

	Languages?: Record<string, unknown>;

	LanguageFeatures?: CelLanguageFeaturesServiceLike;

	/** Module singleton from `vs/workbench/contrib/search/common/search.js` (provider-only `register`). */
	WorkspaceSymbolProviderRegistry?: CelWorkspaceSymbolProviderRegistryLike;

	/** Module singleton from `vs/workbench/contrib/callHierarchy/common/callHierarchy.js`. */
	CallHierarchyProviderRegistry?: CelLanguageFeatureRegistryLike;

	/** Module singleton from `vs/workbench/contrib/typeHierarchy/common/typeHierarchy.js`. */
	TypeHierarchyProviderRegistry?: CelLanguageFeatureRegistryLike;

	/** Top-level aliases for the hierarchy registries (same instances). */
	callHierarchyProvider?: CelLanguageFeatureRegistryLike;

	typeHierarchyProvider?: CelLanguageFeatureRegistryLike;

	Markers?: Record<string, unknown>;

	SCM?: Record<string, unknown>;

	SCMService?: Record<string, unknown>;

	/** `ISCMViewService`: focused-repository selection (`onDidFocusRepository`, `focusedRepository`). */
	SCMView?: Record<string, unknown>;

	SCMViewService?: Record<string, unknown>;

	QuickDiff?: CelQuickDiffServiceLike;

	QuickDiffService?: CelQuickDiffServiceLike;

	TestService?: Record<string, unknown>;

	Tests?: Record<string, unknown>;

	TestProfileService?: Record<string, unknown>;

	TestProfiles?: Record<string, unknown>;

	TestResultService?: Record<string, unknown>;

	TestResults?: Record<string, unknown>;

	Configuration?: { reloadConfiguration?: () => unknown };

	/** `ITextFileService` short alias; same instance as `TextFileService`. */
	TextFile?: CelTextFileServiceLike;

	/** `ITextFileService` canonical key; Sky's save/saveAs handlers look it up first. */
	TextFileService?: CelTextFileServiceLike;

	/** Lowercase alias of `TextFileService`. */
	textFileService?: CelTextFileServiceLike;

	CodeEditor?: Record<string, unknown>;

	CodeEditorService?: Record<string, unknown>;

	Tasks?: Record<string, unknown>;

	TaskService?: Record<string, unknown>;

	Debug?: Record<string, unknown>;

	CustomEditor?: Record<string, unknown>;

	WebviewPanels?: Record<string, unknown>;

	WebviewViews?: Record<string, unknown>;

	/** `IWebviewService`: creates the webview elements Sky mounts in editor inset view zones. */
	Webview?: CelWebviewServiceLike;

	WebviewService?: CelWebviewServiceLike;

	/** `ICommentService`: registers bridge controllers and paints mirrored threads in the Comments viewlet. */
	Comment?: CelCommentServiceLike;

	CommentService?: CelCommentServiceLike;

	Emitter?: new () => unknown;

	Disposable?: unknown;

	ToDisposable?: unknown;

	ResourceTree?: new (...args: unknown[]) => unknown;

	UriIdentity?: Record<string, unknown>;

	VSBuffer?: unknown;

	WorkbenchTheme?: Record<string, unknown>;

	Theme?: Record<string, unknown>;

	Workspace?: Record<string, unknown>;

	Lifecycle?: Record<string, unknown>;

	Layout?: Record<string, unknown>;

	Storage?: Record<string, unknown>;

	Product?: Record<string, unknown>;

	Keybinding?: Record<string, unknown>;

	File?: Record<string, unknown>;

	/** `IFileDialogService` from `vs/platform/dialogs/common/dialogs.js`. */
	FileDialog?: CelFileDialogServiceLike;

	/** Canonical alias of `FileDialog`. */
	FileDialogService?: CelFileDialogServiceLike;

	/** `IDialogService` from `vs/platform/dialogs/common/dialogs.js`. */
	Dialog?: CelDialogServiceLike;

	/** Canonical alias of `Dialog`. */
	DialogService?: CelDialogServiceLike;

	Host?: Record<string, unknown>;

	Extension?: Record<string, unknown>;

	PaneComposite?: Record<string, unknown>;

	ViewDescriptor?: Record<string, unknown>;

	Activity?: Record<string, unknown>;

	ContextKey?: Record<string, unknown>;

	Clipboard?: Record<string, unknown>;

	ViewRegistrySnapshot?: () => {
		containers: number;

		views: number;

		containerSample?: string[];

		viewSample?: string[];
	};
}

/** The subset of `ITextFileService` the Sky bridge calls to save by URI. */
interface CelTextFileServiceLike {
	/** Save the resource's working copy; resolves the saved URI or `undefined`. */
	save?: (Resource: unknown, Options?: unknown) => Promise<unknown>;

	/** Save the resource under a new target; resolves the target URI or `undefined` when cancelled. */
	saveAs?: (
		Source: unknown,

		Target?: unknown,

		Options?: unknown,
	) => Promise<unknown>;
}

/**
 * The subset of `IFileDialogService` the Sky bridge calls. Both methods take
 * the workbench `IOpenDialogOptions`/`ISaveDialogOptions` shape
 * (`title`, `defaultUri`, `filters`, `canSelectFiles`, `canSelectFolders`,
 * `canSelectMany`, `openLabel`/`saveLabel`) and resolve to `URI` objects, so
 * Sky converts the result back to filesystem path strings for Mountain.
 */
interface CelFileDialogServiceLike {
	/** Show the workbench open dialog; `undefined` when cancelled. */
	showOpenDialog?: (
		Options: Record<string, unknown>,
	) => Promise<unknown[] | undefined>;

	/** Show the workbench save dialog; `undefined` when cancelled. */
	showSaveDialog?: (
		Options: Record<string, unknown>,
	) => Promise<unknown | undefined>;
}

/**
 * The subset of `IDialogService` the Sky bridge calls. `prompt` renders the
 * modal message dialog (`type`, `message`, `detail`, `title`, `buttons`,
 * `cancelButton`); its result is the chosen button's value or `undefined`.
 */
interface CelDialogServiceLike {
	/** Show a modal prompt and resolve the pressed button's value. */
	prompt?: (
		Options: Record<string, unknown>,
	) => Promise<{ result?: unknown } | unknown>;

	/** Show a confirmation dialog. */
	confirm?: (
		Options: Record<string, unknown>,
	) => Promise<{ confirmed?: boolean } | unknown>;
}

/** The accessor returned by `IStatusbarService.addEntry`. */
interface CelStatusbarEntryAccessor {
	/** Replace the entry. */
	update(Entry: unknown): void;

	/** Remove the entry. */
	dispose(): void;
}

/** The subset of `IStatusbarService` the Sky bridge writes to. */
interface CelStatusbarServiceLike {
	/** Add an entry under `<ID>` and return its accessor. */
	addEntry(
		Entry: unknown,

		ID: string,

		Alignment: number,

		Priority?: number,
	): CelStatusbarEntryAccessor;
}

/** The subset of `ICommandService` the Sky bridge calls. */
interface CelCommandServiceLike {
	/** Execute command `<ID>` with `<Args>`. */
	executeCommand<T = unknown>(ID: string, ...Args: unknown[]): Promise<T>;
}

/** The subset of `CommandsRegistry` the Sky bridge calls. */
interface CelCommandRegistryLike {
	/** Register a command handler; the returned disposable unregisters it. */
	registerCommand(
		ID: string,

		Handler: (...Args: unknown[]) => unknown,
	): { dispose(): void };
}

/** The subset of `IQuickDiffService` the Sky bridge registers providers with. */
interface CelQuickDiffServiceLike {
	/** Register a quick-diff provider; the returned disposable unregisters it. */
	addQuickDiffProvider(
		Provider: CelQuickDiffProviderRegistration,
	): CelQuickDiffRegistration | undefined;
}

/** The disposable returned by `IQuickDiffService.addQuickDiffProvider`. */
interface CelQuickDiffRegistration {
	/** Unregister the provider; absent on a host that returns a bare handle. */
	dispose?: () => void;
}

/** The quick-diff provider shape `InstallSCM` registers with `IQuickDiffService`. */
interface CelQuickDiffProviderRegistration {
	id: string;

	label: string;

	rootUri: unknown;

	kind?: string;

	selector?: unknown;

	getOriginalResource: (Uri: unknown) => unknown;
}

/** The subset of `ISearchService` the Sky bridge writes to. */
interface CelSearchServiceLike {
	/** Register a search result provider for `<Scheme>` and `<Type>`. */
	registerSearchResultProvider(
		Scheme: string,

		Type: number,

		Provider: unknown,
	): { dispose(): void };
}

/** The subset of `IOutputChannel` the Sky bridge writes to. */
interface CelOutputChannelLike {
	/** Append text. */
	append?(Text: string): void;

	/** Clear the channel. */
	clear?(): void;

	/** Replace the content. */
	replace?(Text: string): void;

	/** Dispose the channel. */
	dispose?(): void;
}

/** The subset of `IOutputService` the Sky bridge reads. */
interface CelOutputServiceLike {
	/** Return the live channel for `<ID>`. */
	getChannel?(ID: string): CelOutputChannelLike | undefined;

	/** Reveal the Output view on `<ID>`. */
	showChannel?(ID: string, PreserveFocus?: boolean): Promise<void> | void;

	/** List known channel descriptors. */
	getChannelDescriptors?(): unknown[];
}

/** The subset of `IOutputChannelRegistry` the Sky bridge writes to. */
interface CelOutputChannelRegistryLike {
	/** Register a channel descriptor; `IOutputService` then creates the live channel. */
	registerChannel?(Descriptor: {
		id: string;

		label: string;

		log: boolean;
	}): void;

	/** Look up a descriptor. */
	getChannel?(ID: string): unknown;

	/** List descriptors. */
	getChannels?(): unknown[];

	/** Remove a channel. */
	removeChannel?(ID: string): void;
}

/** The subset of `IViewsService` the Sky bridge reads. */
interface CelViewsServiceLike {
	/** Open (and optionally focus) a view. */
	openView?(ID: string, Focus?: boolean): Promise<unknown> | unknown;

	/** Whether a view is visible. */
	isViewVisible?(ID: string): boolean;

	/** Return the active view with `<ID>`. */
	getActiveViewWithId?(ID: string): unknown;
}

/** The subset of `IDecorationsService` the Sky bridge probes. */
interface CelDecorationsServiceLike {
	/** Register a resource decoration provider. */
	registerDecorationsProvider?(Provider: unknown): { dispose(): void };

	/** Return the decoration for `<URI>`. */
	getDecoration?(URI: unknown): unknown;
}

/** The subset of `IEditorService` the Sky bridge reads. */
interface CelEditorServiceLike {
	/** Active editor input. */
	activeEditor?: unknown;

	/** Visible editor panes/controls. */
	visibleEditorPanes?: unknown[];

	/** Open an editor input. */
	openEditor?(Input: unknown, Options?: unknown): Promise<unknown>;

	/** Subscribe to active-editor changes. */
	onDidActiveEditorChange?(Callback: (Editor: unknown) => void): {
		dispose(): void;
	};

	/** Close one editor in its group (vanilla `IEditorService.closeEditor`). */
	closeEditor?(
		Identifier: { editor: unknown; groupId: number | string },

		Options?: { preserveFocus?: boolean; force?: boolean },
	): Promise<unknown> | unknown;

	/** Close several editors in their groups (vanilla `IEditorService.closeEditors`). */
	closeEditors?(
		Identifiers: ReadonlyArray<{
			editor: unknown;

			groupId: number | string;
		}>,

		Options?: { preserveFocus?: boolean; force?: boolean },
	): Promise<unknown> | unknown;
}

/**
 * The subset of `IEditorGroupsService` the Sky bridge reads and closes
 * through. `groups`/`activeGroup` drive the tab snapshot; `group.closeEditors`
 * and `group.closeAllEditors` are the workbench tab close service used by
 * `InstallEditorOperations`' tab-close handlers, and `removeGroup` drops a
 * group after `closeAllEditors` empties it.
 */
interface CelEditorGroupsServiceLike {
	/** Live groups in the main editor part, in display order. */
	readonly groups?: ReadonlyArray<CelEditorGroupLike>;

	/** The focused group. */
	readonly activeGroup?: CelEditorGroupLike;

	/** Resolve a group by numeric id. */
	getGroup?(Identifier: number): CelEditorGroupLike | undefined;

	/** Groups in the requested order (vanilla `GroupsOrder`). */
	getGroups?(Order?: number): ReadonlyArray<CelEditorGroupLike>;

	/** Drop a group (the workbench keeps the last root group). */
	removeGroup?(Group: CelEditorGroupLike | number): void;

	/** Subscribe to active-group changes. */
	onDidChangeActiveGroup?(
		Callback: (Group: CelEditorGroupLike) => void,
	): unknown;

	/** Subscribe to group additions. */
	onDidAddGroup?(Callback: (Group: CelEditorGroupLike) => void): unknown;

	/** Subscribe to group removals. */
	onDidRemoveGroup?(Callback: (Group: CelEditorGroupLike) => void): unknown;

	/** Subscribe to editor close events (`onDidCloseEditor`). */
	onDidCloseEditor?(Callback: (Event: unknown) => void): unknown;
}

/** The subset of `IEditorGroup` the Sky bridge reads and closes through. */
interface CelEditorGroupLike {
	/** Numeric group id. */
	readonly id?: number;

	/** 0-based group index in the editor part. */
	readonly index?: number;

	/** Open editors (tabs) in display order. */
	readonly editors?: ReadonlyArray<unknown>;

	/** Number of open editors. */
	readonly count?: number;

	/** Whether the group has no open editors. */
	readonly isEmpty?: boolean;

	/** The active editor input. */
	readonly activeEditor?: unknown;

	/** Whether `Editor` is the active editor of this group. */
	isActive?(Editor: unknown): boolean;

	/** Whether the tab at `Index` is sticky (pinned). */
	isSticky?(Index: number): boolean;

	/** Whether the tab at `Index` is pinned (preview flag). */
	isPinned?(Index: number): boolean;

	/** Close the given editors in this group. */
	closeEditors?(
		Editors: unknown[],

		Options?: { preserveFocus?: boolean; force?: boolean },
	): Promise<boolean> | boolean;

	/** Close one editor in this group. */
	closeEditor?(
		Editor?: unknown,

		Options?: { preserveFocus?: boolean; force?: boolean },
	): Promise<boolean> | boolean;

	/** Close every editor in this group. */
	closeAllEditors?(
		Options?: Record<string, unknown>,
	): Promise<boolean> | boolean;

	/** Subscribe to group-model changes (tab open/close/move/active). */
	onDidModelChange?(Callback: (Event: unknown) => void): unknown;

	/** Subscribe to moves between groups. */
	onDidMoveEditor?(Callback: (Event: unknown) => void): unknown;
}

/** The subset of VS Code's `LanguageFeatureRegistry` the Sky bridge writes to. */
interface CelLanguageFeatureRegistryLike {
	/** Register a provider for `<Selector>`; the returned disposable unregisters it. */
	register(
		Selector: { exclusive?: boolean; language?: string },

		Provider: unknown,
	): { dispose(): void };
}

/**
 * The subset of VS Code's `WorkspaceSymbolProviderRegistry` the Sky bridge
 * writes to. Unlike `LanguageFeatureRegistry` it is not selector-keyed:
 * `register(provider)` takes the provider as its only argument, and workbench
 * quick open (`getWorkspaceSymbols`) invokes
 * `provider.provideWorkspaceSymbols(query, token)` on every registered
 * provider.
 */
interface CelWorkspaceSymbolProviderRegistryLike {
	/** Register a workspace-symbol provider; the returned disposable unregisters it. */
	register(Provider: unknown): { dispose(): void };
}

/**
 * The subset of `ILanguageFeaturesService` the Sky bridge registers providers
 * on. Each field is a `LanguageFeatureRegistry` keyed by the workbench's
 * provider registry name; `InstallLanguageFeatures` registers wildcard
 * providers on the ones present.
 */
interface CelLanguageFeaturesServiceLike {
	/** Completion provider registry. */
	completionProvider?: CelLanguageFeatureRegistryLike;

	/** Hover provider registry. */
	hoverProvider?: CelLanguageFeatureRegistryLike;

	/** Signature-help provider registry. */
	signatureHelpProvider?: CelLanguageFeatureRegistryLike;

	/** Definition provider registry. */
	definitionProvider?: CelLanguageFeatureRegistryLike;

	/** Type-definition provider registry. */
	typeDefinitionProvider?: CelLanguageFeatureRegistryLike;

	/** Implementation provider registry. */
	implementationProvider?: CelLanguageFeatureRegistryLike;

	/** Reference provider registry. */
	referenceProvider?: CelLanguageFeatureRegistryLike;

	/** Document-highlight provider registry. */
	documentHighlightProvider?: CelLanguageFeatureRegistryLike;

	/** Document-symbol provider registry. */
	documentSymbolProvider?: CelLanguageFeatureRegistryLike;

	/** Code-action provider registry. */
	codeActionProvider?: CelLanguageFeatureRegistryLike;

	/** Code-lens provider registry. */
	codeLensProvider?: CelLanguageFeatureRegistryLike;

	/** Whole-document formatting provider registry. */
	documentFormattingEditProvider?: CelLanguageFeatureRegistryLike;

	/** Range-formatting provider registry. */
	documentRangeFormattingEditProvider?: CelLanguageFeatureRegistryLike;

	/** On-type formatting provider registry. */
	onTypeFormattingEditProvider?: CelLanguageFeatureRegistryLike;

	/** Rename provider registry. */
	renameProvider?: CelLanguageFeatureRegistryLike;

	/** Document-link provider registry. */
	linkProvider?: CelLanguageFeatureRegistryLike;

	/** Color provider registry. */
	colorProvider?: CelLanguageFeatureRegistryLike;

	/** Folding-range provider registry. */
	foldingRangeProvider?: CelLanguageFeatureRegistryLike;

	/** Declaration provider registry. */
	declarationProvider?: CelLanguageFeatureRegistryLike;

	/** Selection-range provider registry. */
	selectionRangeProvider?: CelLanguageFeatureRegistryLike;

	/** Inlay-hint provider registry. */
	inlayHintsProvider?: CelLanguageFeatureRegistryLike;

	/** Full-document semantic-token provider registry. */
	documentSemanticTokensProvider?: CelLanguageFeatureRegistryLike;

	/** Range semantic-token provider registry. */
	documentRangeSemanticTokensProvider?: CelLanguageFeatureRegistryLike;

	/** Linked-editing-range provider registry. */
	linkedEditingRangeProvider?: CelLanguageFeatureRegistryLike;

	/** Evaluatable-expression provider registry. */
	evaluatableExpressionProvider?: CelLanguageFeatureRegistryLike;

	/** Inline-values provider registry. */
	inlineValuesProvider?: CelLanguageFeatureRegistryLike;

	/** Document-paste-edit provider registry. */
	documentPasteEditProvider?: CelLanguageFeatureRegistryLike;

	/** Document-drop-edit provider registry. */
	documentDropEditProvider?: CelLanguageFeatureRegistryLike;

	/** Inline-completion provider registry. */
	inlineCompletionsProvider?: CelLanguageFeatureRegistryLike;

	/** Multi-document-highlight provider registry. */
	multiDocumentHighlightProvider?: CelLanguageFeatureRegistryLike;

	/** New-symbol-names provider registry. */
	newSymbolNamesProvider?: CelLanguageFeatureRegistryLike;

	/** Structural-diff provider registry. */
	structuralDiffProvider?: CelLanguageFeatureRegistryLike;

	/**
	 * Call-hierarchy provider registry (published by `CELExposeAccessor` on
	 * the service instance; `| undefined` makes the optional value explicit).
	 */
	callHierarchyProvider?: CelLanguageFeatureRegistryLike | undefined;

	/**
	 * Type-hierarchy provider registry (published by `CELExposeAccessor` on
	 * the service instance; `| undefined` makes the optional value explicit).
	 */
	typeHierarchyProvider?: CelLanguageFeatureRegistryLike | undefined;
}

/** The subset of `ITreeViewDragAndDropController` the Sky bridge attaches. */
interface CelTreeViewDragAndDropControllerLike {
	/** Mime types accepted on drop. */
	readonly dropMimeTypes: string[];

	/** Mime types provided on drag. */
	readonly dragMimeTypes: string[];

	/** Ask Cocoon for the drag payload. */
	handleDrag?(
		Handles: string[],

		OperationUuid: string,

		Token: unknown,
	): Promise<unknown>;

	/** Tell Cocoon the drag operation ended. */
	handleDragEnd?(OperationUuid: string): void;

	/** Forward a drop to Cocoon. */
	handleDrop?(
		Transfer: unknown,

		Target: { handle?: string } | undefined,

		Token: unknown,

		OperationUuid?: string,

		SourceTreeId?: string,

		SourceTreeItemHandles?: string[],
	): Promise<void>;
}

/** The subset of `ITreeView` the Sky bridge reads and writes. */
interface CelTreeViewLike {
	/** Data provider attached by `InstallTreeView`. */
	dataProvider?: unknown;

	/** Workbench drag/drop controller attached by `Bridge.ts`. */
	dragAndDropController?: CelTreeViewDragAndDropControllerLike;

	/** Toolbar/selection flags applied from the create payload. */
	showCollapseAllAction?: boolean;

	/** Multi-select flag. */
	canSelectMany?: boolean;

	/** Extension-managed checkbox flag. */
	manuallyManageCheckboxes?: boolean;

	/** View title. */
	title?: string;

	/** View description. */
	description?: string | undefined;

	/** Empty-state message. */
	message?: unknown;

	/** Re-render the view. */
	refresh?(
		TreeItems?: readonly unknown[],

		CheckboxesChanged?: readonly unknown[],
	): Promise<void>;
}

/** The subset of VS Code's `URI` class the Sky bridge calls. */
interface CelURICtorLike {
	/** Build a `file:` URI. */
	file(Path: string): unknown;

	/** Parse a URI string. */
	parse(Value: string, Strict?: boolean): unknown;

	/** Build a URI from components. */
	from(Components: Record<string, unknown>): unknown;

	/** Revive a serialized `URIComponents` value. */
	revive?(Value: unknown): unknown;
}

interface InputBoxLike {
	placeholder?: string;

	prompt?: string;

	value?: string;

	valueSelection?: [number, number];

	password?: boolean;

	title?: string;

	step?: number;

	totalSteps?: number;

	ignoreFocusOut?: boolean;

	enabled?: boolean;

	busy?: boolean;

	severity?: number;

	validationMessage?: string | { content: string; severity?: number };

	buttons?: QuickInputButtonLike[];

	dispose: () => void;

	onDidAccept: (Callback: () => void) => void;

	onDidHide: (Callback: () => void) => void;

	onDidChangeValue?: (Callback: (Value: string) => void) => void;

	onDidTriggerButton?: (Callback: (Button: any) => void) => void;

	hide?: () => void;

	show: () => void;
}

interface QuickPickItemLike {
	label: string;

	handle?: number;

	type?: "separator" | "item";

	description?: unknown;

	detail?: unknown;

	picked?: boolean;

	alwaysShow?: boolean;

	iconPath?: unknown;

	iconClass?: string;

	iconPathDto?: unknown;

	resourceUri?: unknown;

	tooltip?: unknown;

	buttons?: QuickInputButtonLike[];
}

interface QuickPickLike {
	placeholder?: string;

	prompt?: string;

	title?: string;

	step?: number;

	totalSteps?: number;

	matchOnDescription?: boolean;

	matchOnDetail?: boolean;

	sortByLabel?: boolean;

	canSelectMany?: boolean;

	ignoreFocusOut?: boolean;

	busy?: boolean;

	value?: string;

	valueSelection?: [number, number];

	severity?: number;

	validationMessage?: string | { content: string; severity?: number };

	buttons?: QuickInputButtonLike[];

	items: QuickPickItemLike[];

	activeItems?: QuickPickItemLike[];

	selectedItems: QuickPickItemLike[];

	dispose: () => void;

	onDidAccept: (Callback: () => void) => void;

	onDidHide: (Callback: () => void) => void;

	onDidChangeValue?: (Callback: (Value: string) => void) => void;

	onDidTriggerButton?: (Callback: (Button: any) => void) => void;

	onDidChangeActive?: (
		Callback: (Items: QuickPickItemLike[]) => void,
	) => void;

	onDidChangeSelection?: (
		Callback: (Items: QuickPickItemLike[]) => void,
	) => void;

	onDidTriggerItemButton?: (
		Callback: (Event: {
			item: QuickPickItemLike;

			button: QuickInputButtonLike;
		}) => void,
	) => void;

	hide?: () => void;

	show: () => void;
}

interface QuickInputButtonLike {
	handle?: number;

	iconPath?: unknown;

	iconClass?: string;

	iconPathDto?: unknown;

	tooltip?: string;

	location?: number;

	toggle?: { checked?: boolean };

	alwaysVisible?: boolean;

	secondary?: boolean;

	label?: string;
}

interface InputBoxOptions {
	Prompt?: string;

	PlaceHolder?: string;

	prompt?: string;

	placeHolder?: string;

	Value?: string;

	value?: string;

	Password?: boolean;

	password?: boolean;

	/** `InputBox::Struct` serializes the flag as `isPassword` (camelCase). */
	isPassword?: boolean;

	Title?: string;

	title?: string;

	Step?: number;

	step?: number;

	TotalSteps?: number;

	totalSteps?: number;

	IgnoreFocusOut?: boolean;

	ignoreFocusOut?: boolean;

	/** Selection range of the prefilled value (`[start, end]`). */
	valueSelection?: [number, number];

	ValueSelection?: [number, number];
}

interface QuickPickOptions {
	PlaceHolder?: string;

	placeHolder?: string;

	Placeholder?: string;

	Title?: string;

	title?: string;

	Step?: number;

	step?: number;

	TotalSteps?: number;

	totalSteps?: number;

	MatchOnDescription?: boolean;

	matchOnDescription?: boolean;

	MatchOnDetail?: boolean;

	matchOnDetail?: boolean;

	CanPickMany?: boolean;

	canPickMany?: boolean;

	IgnoreFocusOut?: boolean;

	ignoreFocusOut?: boolean;
}

interface MessageActionPayload {
	Message?: string;

	message?: string;

	Severity?: string;

	severity?: string;

	Actions?: Array<{ title: string }>;

	actions?: Array<{ title: string }>;

	/** Supporting text shown by the modal prompt (`MainThreadMessageOptions.detail`). */
	detail?: string;

	Detail?: string;

	/** Render the message as a modal dialog instead of a notification toast. */
	modal?: boolean;

	Modal?: boolean;

	/** Optional dialog title (`MainThreadMessageOptions` extensions). */
	title?: string;

	Title?: string;

	/** Extension attribution (`MainThreadMessageOptions.source`). */
	source?: { identifier?: { value?: string }; id?: string; label?: string };

	Source?: { identifier?: { value?: string }; id?: string; label?: string };

	useCustom?: boolean;

	notificationId?: string;
}

interface ShowMessageRequest {
	RequestIdentifier?: string;

	Payload?: {
		Severity?: string;

		severity?: string;

		Message?: string;

		message?: string;

		Options?: MessageActionPayload;

		options?: MessageActionPayload;

		/** Sibling ext-host message options emitted by `Window.ShowMessage`. */
		MessageOptions?: MessageActionPayload;

		messageOptions?: MessageActionPayload;
	};

	severity?: string;

	message?: string;

	actions?: string[];
}

/**
 * Minimal `ITerminalLinkProviderService` shape: one link provider can be
 * registered; the workbench invokes `provideLinks(instance, line)` for
 * hovered terminal lines. The returned provider object is owned by the
 * bridge, which forwards to Cocoon's `$provideLinks`/`$activateLink` routes.
 */
interface CelTerminalLinkProviderServiceLike {
	registerLinkProvider: (Provider: unknown) => { dispose?: () => void };
}

/**
 * Minimal `ITerminalCompletionService` shape. Registration is keyed by
 * extension identifier + provider id and accepts optional trigger characters.
 */
interface CelTerminalCompletionServiceLike {
	registerTerminalCompletionProvider: (
		ExtensionIdentifier: string,

		ID: string,

		Provider: unknown,
		...TriggerCharacters: string[]
	) => { dispose?: () => void };
}

/**
 * Minimal `ITerminalQuickFixService` shape. The workbench calls
 * `provideTerminalQuickFixes(command, lines, options, token)` on the
 * registered provider when a contributed quick-fix selector matches.
 */
interface CelTerminalQuickFixServiceLike {
	registerQuickFixProvider: (
		ID: string,

		Provider: unknown,
	) => { dispose?: () => void };
}

/**
 * Minimal `ITerminalProfileService` shape: contributed profile providers are
 * looked up by `(extensionIdentifier, id)` and invoked through
 * `createContributedTerminalProfile(options)`.
 */
interface CelTerminalProfileServiceLike {
	registerTerminalProfileProvider: (
		ExtensionIdentifier: string,

		ID: string,

		Provider: unknown,
	) => { dispose?: () => void };
}

/**
 * Minimal `INotebookService` shape: the workbench notebook document registry.
 * Sky's notebook bridge reads existing models (`getNotebookTextModel(s)`) and
 * contributed types; `createNotebookTextModel` / `registerNotebookSerializer`
 * are optional because they require a serializer for the view type.
 */
interface CelNotebookServiceLike {
	getNotebookTextModel?: (Uri: unknown) => unknown;

	getNotebookTextModels?: () => unknown[];

	createNotebookTextModel?: (
		ViewType: string,

		Uri: unknown,

		Stream?: unknown,
	) => Promise<unknown>;

	getContributedNotebookType?: (ViewType: string) => unknown;

	getContributedNotebookTypes?: (Resource?: unknown) => unknown[];

	registerNotebookSerializer?: (
		ViewType: string,

		ExtensionData: unknown,

		Serializer: unknown,
	) => { dispose?: () => void };

	onDidAddNotebookDocument?: (Listener: (Model: unknown) => void) => unknown;

	onDidRemoveNotebookDocument?: (
		Listener: (Model: unknown) => void,
	) => unknown;
}

/**
 * Minimal `INotebookEditorService` shape: the live workbench notebook editor
 * widgets. `listNotebookEditors()` yields editors whose `getId()` and
 * `getViewModel().notebookDocument.uri` identify the editor/URI pair Sky
 * reports to the extension host.
 */
interface CelNotebookEditorServiceLike {
	listNotebookEditors?: () => CelNotebookEditorWidgetLike[];

	getNotebookEditor?: (
		EditorId: string,
	) => CelNotebookEditorWidgetLike | undefined;

	onDidAddNotebookEditor?: (
		Listener: (Editor: CelNotebookEditorWidgetLike) => void,
	) => unknown;

	onDidRemoveNotebookEditor?: (
		Listener: (Editor: CelNotebookEditorWidgetLike) => void,
	) => unknown;
}

/** Minimal notebook editor widget shape used by the Sky notebook bridge. */
interface CelNotebookEditorWidgetLike {
	getId?: () => string;

	getViewModel?: () => {
		notebookDocument?: { uri?: unknown };
	};
}

/**
 * Minimal `INotebookEditorModelResolverService` shape: resolves (or creates)
 * the notebook editor model for a URI; the resolved reference exposes
 * `object.notebook` (uri, cells, metadata) and `dispose()`.
 */
interface CelNotebookEditorModelResolverServiceLike {
	resolve?: (
		Uri: unknown,

		ViewType?: unknown,

		Options?: unknown,
	) => Promise<{
		object?: { notebook?: { uri?: unknown; cells?: unknown[] } };

		dispose?: () => void;
	}>;
}

/**
 * Minimal `INotebookRendererMessagingService` shape: `onShouldPostMessage`
 * fires when a notebook renderer posts to its extension (`{ editorId,
 * rendererId, message }`) and `receiveMessage(editorId, rendererId, message)`
 * delivers an extension-to-renderer message.
 */
interface CelNotebookRendererMessagingServiceLike {
	onShouldPostMessage?: (
		Listener: (Event: {
			editorId?: string;

			rendererId?: string;

			message?: unknown;
		}) => void,
	) => unknown;

	receiveMessage?: (
		EditorId: string,

		RendererId: string,

		Message: unknown,
	) => void;

	prepare?: (RendererId: string) => void;
}

/**
 * Minimal `INotebookKernel` shape: one registered kernel controller. Sky
 * builds this object from Mountain's `sky://notebook/kernel-*` payloads and
 * registers it with `INotebookKernelService.registerKernel`; the workbench
 * calls `executeNotebookCellsRequest`/`cancelNotebookCellExecution` when a
 * cell run or cancellation is requested.
 */
interface CelNotebookKernelLike {
	id: string;

	viewType: string;

	extension?: unknown;

	implementsInterrupt?: boolean;

	label: string;

	description?: string;

	detail?: string;

	supportedLanguages: string[];

	implementsExecutionOrder?: boolean;

	hasVariableProvider?: boolean;

	localResourceRoot?: unknown;

	preloadUris?: unknown[];

	preloadProvides?: string[];

	onDidChange?: (
		Listener: (Event: Record<string, boolean | undefined>) => void,
	) => unknown;

	executeNotebookCellsRequest?: (
		Uri: unknown,

		CellHandles: number[],
	) => Promise<void>;

	cancelNotebookCellExecution?: (
		Uri: unknown,

		CellHandles: number[],
	) => Promise<void>;

	provideVariables?: (
		NotebookUri: unknown,

		ParentId: unknown,

		Kind: string,

		Start: number,

		Token: unknown,
	) => unknown;
}

/**
 * Minimal `INotebookKernelService` shape: kernel registration, matching,
 * selection and affinity. `onDidChangeSelectedNotebooks` fires with
 * `{ notebook, oldKernel, newKernel }` and is forwarded to Cocoon's
 * `ExtHostNotebookKernels$acceptNotebookAssociation`.
 */
interface CelNotebookKernelServiceLike {
	registerKernel?: (Kernel: CelNotebookKernelLike) => {
		dispose?: () => void;
	};

	getMatchingKernel?: (Notebook: unknown) => {
		all?: CelNotebookKernelLike[];

		selected?: CelNotebookKernelLike;

		suggestions?: CelNotebookKernelLike[];

		hidden?: CelNotebookKernelLike[];
	};

	selectKernelForNotebook?: (
		Kernel: CelNotebookKernelLike | undefined,

		Notebook: unknown,
	) => void;

	preselectKernelForNotebook?: (
		Kernel: CelNotebookKernelLike,

		Notebook: unknown,
	) => void;

	updateKernelNotebookAffinity?: (
		Kernel: CelNotebookKernelLike,

		Notebook: unknown,

		Preference: number | undefined,
	) => void;

	onDidChangeSelectedNotebooks?: (
		Listener: (Event: {
			notebook?: unknown;

			oldKernel?: string;

			newKernel?: string;
		}) => void,
	) => unknown;

	onDidAddKernel?: (
		Listener: (Kernel: CelNotebookKernelLike) => void,
	) => unknown;

	onDidRemoveKernel?: (
		Listener: (Kernel: CelNotebookKernelLike) => void,
	) => unknown;

	notifyVariablesChange?: (NotebookUri: unknown) => void;
}

declare var __CEL_SERVICES__: CelServicesProbe | undefined;

/**
 * The subset of `IWebviewService` the Sky editor bridge uses to paint
 * extension editor insets. `createWebviewElement` returns an
 * `IWebviewElement` (`mountTo`, `setHtml`, `postMessage`, `contentOptions`,
 * `onMessage`, `dispose`).
 */
interface CelWebviewServiceLike {
	/** The currently focused webview. */
	readonly activeWebview?: unknown;

	/** Every live webview. */
	readonly webviews?: Iterable<unknown>;

	/** Create a basic webview element (vanilla `MainThreadEditorInsets` path). */
	createWebviewElement?(InitInfo: {
		readonly title: string | undefined;

		readonly options: Record<string, unknown>;

		readonly contentOptions: Record<string, unknown>;

		readonly extension:
			{ readonly id?: unknown; readonly location?: unknown } | undefined;
	}): CelWebviewElementLike;

	/** Create a lazily created webview overlay. */
	createWebviewOverlay?(InitInfo: Record<string, unknown>): unknown;
}

/** The subset of `IWebviewElement` the inset view-zone host calls. */
interface CelWebviewElementLike {
	mountTo?(DomNode: HTMLElement, Window: unknown): void;

	setHtml?(Html: string): void;

	postMessage?(
		Message: unknown,

		Transfer?: readonly ArrayBuffer[],
	): Promise<boolean> | void;

	contentOptions?: Record<string, unknown>;

	onMessage?(
		Listener: (Event: { message?: unknown }) => void,
	): { dispose?(): void } | void;

	dispose?(): void;
}

/**
 * Minimal `ICommentService` shape the Sky comments bridge writes to. The
 * bridge registers one `ICommentController` per Mountain controller and feeds
 * thread changes through `updateComments` so `commentsModel` (and therefore
 * the Comments viewlet) reflects Mountain state.
 */
interface CelCommentServiceLike {
	registerCommentController?(UniqueOwner: string, Control: unknown): void;

	unregisterCommentController?(UniqueOwner?: string): void;

	getCommentController?(UniqueOwner: string): unknown;

	updateComments?(
		OwnerId: string,

		Event: {
			added?: unknown[];

			changed?: unknown[];

			pending?: unknown[];

			removed?: unknown[];
		},
	): void;

	setDocumentComments?(Resource: unknown, CommentInfos: unknown[]): void;

	setWorkspaceComments?(UniqueOwner: string, Threads: unknown[]): void;

	removeWorkspaceComments?(UniqueOwner: string): void;

	updateCommentingRanges?(OwnerId: string, ResourceHints?: unknown): void;

	setCurrentCommentThread?(Thread: unknown): void;

	setActiveEditingCommentThread?(Thread: unknown): void;

	setActiveCommentAndThread?(
		UniqueOwner: string,

		CommentInfo: unknown,
	): Promise<void> | void;

	disposeCommentThread?(OwnerId: string, ThreadId: string): void;

	enableCommenting?(Enable: boolean): void;

	readonly isCommentingEnabled?: boolean;

	readonly commentsModel?: {
		readonly resourceCommentThreads?: unknown[];
	};
}
