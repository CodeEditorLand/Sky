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

	EditorGroups?: Record<string, unknown>;

	Models?: Record<string, unknown>;

	BulkEdit?: Record<string, unknown>;

	Languages?: Record<string, unknown>;

	LanguageFeatures?: CelLanguageFeaturesServiceLike;

	WorkspaceSymbolProviderRegistry?: CelLanguageFeatureRegistryLike;

	Markers?: Record<string, unknown>;

	SCM?: Record<string, unknown>;

	SCMService?: Record<string, unknown>;

	TestService?: Record<string, unknown>;

	Tests?: Record<string, unknown>;

	Configuration?: { reloadConfiguration?: () => unknown };

	TextFile?: Record<string, unknown>;

	CodeEditor?: Record<string, unknown>;

	CodeEditorService?: Record<string, unknown>;

	Tasks?: Record<string, unknown>;

	TaskService?: Record<string, unknown>;

	Debug?: Record<string, unknown>;

	CustomEditor?: Record<string, unknown>;

	WebviewPanels?: Record<string, unknown>;

	WebviewViews?: Record<string, unknown>;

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

	FileDialog?: Record<string, unknown>;

	Dialog?: Record<string, unknown>;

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

	Title?: string;

	title?: string;

	Step?: number;

	step?: number;

	TotalSteps?: number;

	totalSteps?: number;

	IgnoreFocusOut?: boolean;

	ignoreFocusOut?: boolean;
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
	};

	severity?: string;

	message?: string;

	actions?: string[];
}

declare var __CEL_SERVICES__: CelServicesProbe | undefined;
