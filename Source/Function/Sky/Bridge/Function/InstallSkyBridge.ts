/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge.ts: installs the `sky://` event bridge from Mountain to the VS Code workbench.
 *
 * @module Bridge/Function/InstallSkyBridge
 *
 * ## Contract
 *
 * - `InstallSkyBridge() -> Promise<void>`: installs every `sky://*` listener once and resolves when the install (including the replay drain) finishes; concurrent calls share one in-flight promise.
 * - MUST skip installation and resolve when `Disable` is `"true"`, `true` or `"1"` in `import.meta.env`, or `"1"`/`"true"` in `localStorage`.
 * - MUST register each channel through `Register`, which wraps the handler in a try/catch, reports a thrown handler with `RecordDiagnostic`, and records the channel in `FailedChannels` when `listen()` rejects.
 * - MUST keep exactly one listener per `sky://` channel: a channel already registered in this install pass is reported through `RecordDiagnostic` and skipped (the first owner wins; `InstallSkyBridge.ts` registers its own tree-view/native channels before the sub-installers run).
 * - MUST preserve the `cel:*` DOM mirror of channels removed from `InstallFanOut`: `Register` relays `DiagnosticsChanged`, `EditorApplyEdits`/`EditorOpenDocument`/`EditorSaveAll`, `OutputReplace` and `StatusBarDispose`/`StatusBarDisposeEntry`/`StatusBarSetEntry` after the dedicated handler runs; the direct tree-view/native handlers relay `cel:tree-view:reveal`, `cel:tree-view:refresh` and `cel:native:openExternal`.
 * - MUST run each sub-installer through `RunInstaller` so one failure is logged and recorded without stopping the rest.
 * - MUST defer the replay drain while any channel or installer failed, retrying the failed wiring on a bounded 250 ms timer (40 attempts): failed channels keep their attach closure and failed installers keep their thunk; once both sets are empty the buffered events replay exactly once. When the retry budget is spent the drain stays skipped and the incomplete bridge is logged.
 * - Routes `sky://tree-view/reveal` to `Views.openView` and relays `cel:tree-view:reveal` for the item reveal, `sky://tree-view/refresh` to `TreeViewByViewID(...).refresh()`, and `sky://native/openExternal` to `window.open(url, "_blank", "noopener,noreferrer")`.
 * - Attaches the tree-view options and `ITreeView.dragAndDropController` from the `cel:tree-view:create` payload (`showCollapseAll`, `canSelectMany`, `manuallyManageCheckboxes`, `dragMimeTypes`, `dropMimeTypes`, `hasHandleDrag`, `hasHandleDrop`) and clears the controller on `cel:tree-view:dispose`; drag/drop calls travel through `cocoon:request` methods `tree.handleDrag`/`tree.handleDrop` and the `cocoon:notify` method `tree.releaseDragOperation`. A create payload whose view is not resolvable yet keeps its options and is re-applied on `cel:services-ready` and a bounded 250 ms retry (40 attempts), so the toolbar flags and drag/drop controller are not lost when the pane is registered late.
 * - Retains every `asFile()` entry of a `tree.handleDrop` transfer under its `requestId` and `fileData.id` until the drop request settles, and answers `sky://tree-view/resolveDropFileData` UI requests with `{ buffer: base64 }` (or `null` when the request, view or file is unknown) through `ResolveUIRequest`.
 * - `GetServices()` exposes the workbench service bag under canonical aliases (`ViewsService`, `QuickInputService`, `ProgressService`, `EditorService`, `CommandService`, `SCMService`, `Tests`, `DecorationsService`, `OutputService`) without overwriting an exposed key, and `GetOrCreateChannel` registers the descriptor with `IOutputChannelRegistry` when that service is exposed before creating the live channel.
 * - Also invokes `Bridge/InstallLanguageFeatures.ts` and `Bridge/InstallInlineCompletions.ts` in every mode; both installers remain invoked but become no-ops for provider registration under native extension-host RPC (`__LAND_EXTHOST_NATIVE_RPC__` true), where Cocoon raw-relays the stock `MainThreadLanguageFeatures` `$register*`/`$emit*` rows to the stock renderer and the stock renderer is the single owner. In non-native shells only, Sky registers the wildcard Monaco providers as an explicit fallback. The inline-completions unification-state relay stays active in both modes; both installers are non-fatal.
 * - Mirrors extension tunnel providers onto the workbench `ITunnelService` through `Bridge/InstallTunnelForwarding.ts`: Mountain emits `sky://tunnel/provider-changed` from the ext-host `$setTunnelProvider` call, and the installer registers/disposes an `ITunnelProvider` on `Services.TunnelService` whose `forwardPort` sends `cocoon:request` `tunnel.forwardPort` to Cocoon's `ExtHostTunnelService.$forwardPort` and whose `dispose` sends `ExtHostTunnelService$closeTunnel`. No provider extension means no workbench provider (honest unavailable state); a provider error string is passed through.
 * - Registers extension chat participants onto the workbench `IChatAgentService` through `Bridge/InstallChatAgents.ts`: Mountain emits `sky://chat/agent-registered`/`agent-updated`/`agent-unregistered` from the ext-host `MainThreadChatAgents2.$registerAgent`/`$updateAgent`/`$unregisterAgent` calls and `sky://chat/progress`/`anchor-resolve`/`progress-complete` from the ext-host progress callbacks. The installer calls `registerAgentImplementation` (static participant) or `registerDynamicAgent` (derived data), forwards `invoke`/`provideFollowups`/`provideChatTitle`/`provideChatSummary` through `cocoon:request` `ExtHostChatAgents2$*` and `setRequestTools`/`setYieldRequested` through `cocoon:notify`; cancelling the renderer token sends the correlated `Cancel` envelope so Cocoon cancels the ext-host token. `sky:chat:agents` replays registrations after a renderer reload; unregister and cleanup dispose the workbench registration. No participant extension means the service stays empty (honest no-provider state).
 * - Installs the comment-state mirror and viewlet bridge through `Bridge/InstallComments.ts`: `sky://comments/threads-changed` updates an in-memory controller/thread mirror, fans out `cel:comments:threads-changed`, and (when `__CEL_SERVICES__.Comment`/`CommentService` exposes `ICommentService`) registers bridge controllers and applies `updateComments` so the workbench Comments viewlet paints the mirrored threads. `revealThread` becomes the active/current thread; pre-install state is replayed by fetching Mountain's `sky:comments:snapshot` command on install and `cel:services-ready` (`CommentLoaded` -> `Synced`), and a local `__CEL_COMMENTS_SEED__`/`cel:comments:seed` seed remains supported.
 * - Installs the notebook lifecycle mirror through `Bridge/InstallNotebooks.ts`: `sky://notebook/opened`, `sky://notebook/closed` and `sky://notebook/cell-status-bar` fan out as `cel:notebook:*` DOM events, a `cel:notebook:close` DOM event forwards `{ uri }` to Mountain's `sky:notebook:closed` IPC command, and the installer binds opened notebooks to the workbench notebook services exposed on `__CEL_SERVICES__` and drives save/kernel-source-action/variable/renderer-message requests through Mountain's `sky:notebook:*` IPC commands. `sky://notebook/editor-properties-changed` and `sky://notebook/document-changed` are forwarded to Cocoon (`ExtHostNotebookEditors$acceptEditorPropertiesChanged`/`$acceptEditorViewColumns`, `ExtHostNotebookDocuments$acceptModelChanged`), and workbench `INotebookEditor` selection/visible-range listeners forward directly. The kernel channels `sky://notebook/kernel-registered`/`kernel-updated`/`kernel-removed`/`kernel-affinity` register and update workbench kernels through `INotebookKernelService` (`NotebookKernel`/`NotebookKernelService`), forward execute/cancel to `ExtHostNotebookKernels$executeCells`/`$cancelCells`, mirror selection through `$acceptNotebookAssociation`, and apply kind 8/9 output `rawEvents` to the workbench notebook model.
 * - Also runs the shipped icon-theme fallback through `Bridge/InstallIconThemes.ts`: when the workbench `fileIconThemeRegistry` / `productIconThemeRegistry` have no contributions, it locates the shipped extensions root with one existence probe and appends the compile-time color/file-icon/product-icon theme rows from the generated `Generated/Asset/Themes.ts` table (`Maintain.AssetTables`; labels already resolved from `package.nls.json`) through the registry's own `onThemes`, then restores the configured theme. No `package.json` or `package.nls.json` is read or parsed at runtime. Non-fatal and skipped when the extension registry already registered that extension.
 * - Sets `window.__CEL_SKY_BRIDGE_CLEANUP__`, which unlistens every registered channel, and calls it on `pagehide` (`unload` is blocked by the Permissions Policy). The cleanup pass sets `window.__LAND_FORCE_POSTMESSAGE_IPC__ = true` so Tauri's IPC script routes the synchronous unlisten burst through the postMessage transport instead of starting fetches that the navigation aborts.
 * - `RendererBridge` (`TauriBridge` default, `gRPCBridge` for
 *   `Transport=VinegRPC|VinegRPCWeb`, `BrowserBridge` for a browser route
 *   without Tauri/gRPC) is selected at route time by `SelectRendererBridge`
 *   from Wind's `SelectTransport(WindRoute)`: the Tauri bridge wraps the host
 *   `invoke`/`listen` unchanged, the gRPC bridge maps `MountainIPCInvoke` to
 *   `RendererService.Call` (or the `OpenStream` session) and `Listen` to
 *   `RendererService.Watch`, and the browser bridge uses the
 *   `__LAND_BROWSER_HOST__` hook, a Tauri webview's event listener or DOM
 *   events. `Register` listens through `Renderer.Listen`.
 * - `LoadgRPCRendererClient` reads the renderer endpoint/token/shell injected by
 *   Mountain's `WindowBuild` (`window.__LAND_GRPC_ENDPOINT__`,
 *   `window.__LAND_GRPC_TOKEN__`, `window.__LAND_GRPC_SHELL__`), a host object
 *   (`__LAND_HOST__.gRPCEndpoint`/`gRPCToken`) or the process environment and
 *   passes them to `CreategRPCChannelClient({ Endpoint, Token, Shell })`; the
 *   token is never read from the page URL.
 * - The selected host is installed once before workbench boot as
 *   `globalThis.__LAND_HOST__` (the bridge object) with
 *   `globalThis.__LAND_HOST_INVOKE__` set to its `Invoke` port: Rest's
 *   `__LAND_HOST_INVOKE__` boot/enablement programs resolve through that host
 *   on every route, so a Tauri route with `VinegRPC`/`VinegRPCWeb` sends
 *   workbench calls over gRPC instead of Tauri IPC. `InstallHost()` is
 *   idempotent and `ResolveHost()` reads the installed host.
 * - `invoke` is `CorrelateInvoke(Renderer.Invoke)`: every Mountain call carries a correlation id.
 *
 * ## Limits
 *
 * - Event URIs come from Wind's `SkyEvent` table, the TypeScript mirror of Mountain's `SkyEvent` enum; channel-to-handler coverage lives in the sub-installers under `Bridge/`.
 * - Consumer-presence tracking and the services probe are diagnostics-only: they load at idle time and are skipped in a production build (`import.meta.env.PROD`).
 * - An exception thrown by a registered handler is reported to Mountain and swallowed; it does not reach the Tauri listener loop.
 * - `IOutputChannelRegistry` and `IDecorationsService` are exposed by `Rest`'s `CELExposeAccessor` as `OutputChannelRegistry` and `Decorations`/`DecorationsService`; the registry path is live when those keys appear in `__CEL_SERVICES__` and stays dormant on a host that omits them.
 */

import { ResolveOperationClass } from "@codeeditorland/common/Generated/DecisionPolicy/DecisionPolicy.js";

import {
	ScheduleTimeout,
	SystemClock,
	type Timer,
} from "@codeeditorland/common/Target/Function/Clock.js";

import EncodeBytesBase64 from "@codeeditorland/common/Target/Function/EncodeBytesBase64.js";

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { ConsumeFromPayload as ConsumeTraceparent } from "../../../../Workbench/Electron/Traceparent/Bridge.js";

import CorrelateInvoke from "../Correlation/Function/CorrelateInvoke.js";

import Relay from "../Relay/Function/Relay.js";

import {
	CreateKeyedRetryQueue,
	DisposeServiceGates,
	SERVICES_READY_EVENT,
} from "../ServiceReadiness.js";

import { ReadCelService } from "../Services.Registry.js";

import Renderer from "../Value/Renderer.js";

// Every bridge module below receives this function as its `Invoke`
// dependency, so wrapping it here puts a correlation id on every
// `MountainIPCInvoke` the Sky tier sends - one place instead of twenty call
// sites. A caller that mints its own id (to cancel it) keeps it; see
// `Bridge/Correlation.ts`.
const invoke = CorrelateInvoke(
	Renderer.Invoke as unknown as Parameters<typeof CorrelateInvoke>[0],
);

// `cel:*` CustomEvent consumer-presence tracking lives in
// `Bridge/CelDispatchTracking.ts`. These placeholders report no consumer
// and log nothing until `InstallCelDispatchTracking` hydrates them at idle
// time; the install function below replaces both with the real bag.
let _CelConsumers: { has: (Type: string) => boolean } = {

	has: () => false,
};

let _CelDispatchLog: (
	DOMEvent: string,

	HasConsumer: boolean,
) => void = () => {};

// Diagnostics-only chunk - hydrated at idle time from
// `_InstallSkyBridgeOnce` so the dynamic import stays off the boot
// waterfall. The placeholder pair above keeps dispatch sites working
// (no consumer tracking, no log) until hydration completes.
const InstallCelDispatchTracking = async (): Promise<void> => {

	// Consumer-presence tracking patches `document.addEventListener` globally to
	// answer "did anyone subscribe to this cel:* event?". That is a Probe
	// instrument, not product behaviour: a Release must not intercept a DOM
	// method to record observations nobody reads. Returning here also lets Vite
	// drop the tracking chunk; `_CelDispatchLog` keeps its no-op placeholder and
	// the fan-out log degrades to `consumer-present=?`.
	// Static member read: Vite replaces `import.meta.env.PROD` with a boolean
	// literal, so a Release bundle drops the tracking chunk below.
	if (typeof import.meta.env === "object" && import.meta.env.PROD === true)

		return;

	const Tracking = (await import("../CelDispatchTracking.js")).default(
		invoke,
	);

	_CelConsumers = { has: (T: string) => Tracking.HasConsumer(T) };

	_CelDispatchLog = Tracking.Log;
};

// ============================================================================
// VS Code workbench accessor
// ============================================================================

/**
 * Retrieves the VS Code `IWorkbench` stored globally by Mountain.astro.
 * Returns null if the workbench has not loaded yet.
 *
 * Defensive: `window` itself can be undefined under SSR / Astro
 * pre-render evaluation; the global access path is wrapped to keep the
 * function safe to call from any module-eval context.
 */
function GetWorkbench(): {

	commands: {
		executeCommand(id: string, ...args: unknown[]): Promise<unknown>;
	};

	env: { openUri(target: unknown): Promise<boolean> };
} | null {

	try {
		if (typeof window === "undefined") return null;

		return (window as any).__CEL_WORKBENCH__ ?? null;
	} catch {
		return null;
	}
}

// Concrete workbench service handles written by the Output transform
// plugin `ExposeWorkbenchAccessor.ts` at `globalThis.__CEL_SERVICES__`.
// Resolved inside web.main.js right after `workbench.startup()` so the
// DI container has populated every `createDecorator`-registered service.
// Method surfaces (`addEntry`, `executeCommand`, `registerCommand`) are
// stable public API and survive the mangler pass.
/** The statusbar entry accessor the workbench returns from `addEntry`. */
interface CelStatusbarEntryAccessor {

	/** Replace the entry. */
	update(entry: unknown): void;

	/** Remove the entry. */
	dispose(): void;
}

/** The subset of `IStatusbarService` the bridge writes to. */
interface CelStatusbarService {

	/** Add an entry under `<id>` and return its accessor. */
	addEntry(
		entry: unknown,

		id: string,

		alignment: number,

		priority?: number,
	): CelStatusbarEntryAccessor;
}

/** The subset of `ICommandService` the bridge calls. */
interface CelCommandService {

	/** Execute command `<id>` with `<args>`. */
	executeCommand<T = unknown>(id: string, ...args: unknown[]): Promise<T>;
}

/** The subset of `CommandsRegistry` the bridge calls. */
interface CelCommandRegistry {

	/** Register a command handler; the returned disposable unregisters it. */
	registerCommand(
		id: string,

		handler: (...args: unknown[]) => unknown,
	): { dispose(): void };
}

/** The subset of `ISearchService` the bridge writes to. */
interface CelSearchService {

	// `SearchProviderType`: file=0, text=1, aiText=2. Schema is the URI
	// scheme the provider answers for - "file" for local workspace content.
	/** Register the provider for `<scheme>` and search provider `<type>`. */
	registerSearchResultProvider(
		scheme: string,

		type: number,

		provider: unknown,
	): { dispose(): void };
}

// `ITreeView` from `vs/workbench/common/views`. Only the shape Sky
// actually writes to (`dataProvider`) is typed - the rest is optional
// read-only metadata the stock pane handles.
/** The subset of `ITreeView` the bridge reads and writes. */
interface CelTreeView {

	/** Data provider the bridge attaches to answer `getChildren`. */
	dataProvider:
		| undefined
		| {
				getChildren(element?: {
					handle?: string;
				}): Promise<unknown[] | undefined>;

				isTreeEmpty?: boolean;
		  };

	/** View title. */
	title?: string;

	/** View description. */
	description?: string | undefined;

	/** Empty-state message. */
	message?: string | undefined;

	/** Show the collapse-all action in the view toolbar. */
	showCollapseAllAction?: boolean;

	/** Allow selecting multiple tree items. */
	canSelectMany?: boolean;

	/** Whether the extension manages checkbox state itself. */
	manuallyManageCheckboxes?: boolean;

	/** Workbench drag/drop controller attached by the bridge. */
	dragAndDropController?: unknown;

	/** Re-render the view. */
	refresh?(
		treeItems?: readonly unknown[],

		checkboxesChanged?: readonly unknown[],
	): Promise<void>;
}

/**
 * Stock VS Code `URI` class shape. Only the methods Sky-side bridges
 * actually invoke are typed; everything else flows through the workbench
 * as opaque. The full class lives at
 * `vs/base/common/uri.js` in the renderer bundle and is exposed on
 * `__CEL_SERVICES__.URI` by `ExposeWorkbenchAccessor`.
 */
interface CelURICtor {

	/** Build a `file:` URI for `<path>`. */
	file(path: string): CelURI;

	/** Parse a URI string. */
	parse(value: string, strict?: boolean): CelURI;

	/** Build a URI from its components. */
	from(components: {
		scheme: string;

		authority?: string;

		path?: string;

		query?: string;

		fragment?: string;
	}): CelURI;

	/** Revive a serialized `URIComponents` value. */
	revive(value: unknown): CelURI;
}

/** The subset of VS Code's `URI` class the bridge calls. */
interface CelURI {

	/** URI scheme. */
	readonly scheme: string;

	/** URI authority. */
	readonly authority: string;

	/** URI path. */
	readonly path: string;

	/** URI query. */
	readonly query: string;

	/** URI fragment. */
	readonly fragment: string;

	/** Filesystem path form. */
	readonly fsPath: string;

	/** Return a copy with the given components replaced. */
	with(change: {
		scheme?: string;

		authority?: string;

		path?: string;

		query?: string;

		fragment?: string;
	}): CelURI;

	/** Render as a string. */
	toString(skipEncoding?: boolean): string;

	/** Serialize to a `URIComponents` value. */
	toJSON(): unknown;
}

/** The subset of `IOutputChannel` the bridge writes to. */
interface CelOutputChannel {

	/** Append text to the channel. */
	append?(text: string): void;

	/** Clear the channel. */
	clear?(): void;

	/** Replace the channel content. */
	replace?(text: string): void;

	/** Dispose the channel. */
	dispose?(): void;
}

/** The subset of `IOutputService` the bridge reads. */
interface CelOutputService {

	/** Return the live channel for `<id>`, if registered. */
	getChannel?(id: string): CelOutputChannel | undefined;

	/** Show the output view on `<id>`. */
	showChannel?(id: string, preserveFocus?: boolean): Promise<void> | void;

	/** List known channel descriptors. */
	getChannelDescriptors?(): unknown[];
}

/** One descriptor accepted by `IOutputChannelRegistry.registerChannel`. */
interface CelOutputChannelDescriptor {

	/** Channel id. */
	id: string;

	/** Display label. */
	label: string;

	/** Whether this is a log channel. */
	log: boolean;
}

/** The subset of `IOutputChannelRegistry` the bridge writes to. */
interface CelOutputChannelRegistry {

	/** Register a channel descriptor; the output service then creates the channel. */
	registerChannel?(descriptor: CelOutputChannelDescriptor): void;

	/** Look up a registered descriptor. */
	getChannel?(id: string): unknown;

	/** List registered descriptors. */
	getChannels?(): unknown[];

	/** Remove a registered channel. */
	removeChannel?(id: string): void;
}

/** The subset of `IViewsService` the bridge reads. */
interface CelViewsService {

	/** Open (and optionally focus) a view by id. */
	openView?(id: string, focus?: boolean): Promise<unknown> | unknown;

	/** Whether a view is currently visible. */
	isViewVisible?(id: string): boolean;

	/** Return the active view with `<id>`, if any. */
	getActiveViewWithId?(id: string): unknown;
}

/** The subset of `IDecorationsService` the bridge probes. */
interface CelDecorationsService {

	/** Register a resource decoration provider. */
	registerDecorationsProvider?(provider: unknown): { dispose(): void };

	/** Return the decoration for `<uri>`. */
	getDecoration?(uri: unknown): unknown;
}

/** Service handles written to `globalThis.__CEL_SERVICES__` by the workbench accessor. */
interface CelServices {

	/** Any other exposed service. */
	[Key: string]: unknown;

	/** Statusbar service. */
	Statusbar: CelStatusbarService;

	/** Command service. */
	Commands: CelCommandService;

	/** Command registry. */
	CommandRegistry: CelCommandRegistry;

	/** Search service. */
	Search: CelSearchService;

	/** Views service (`IViewsService`). */
	Views?: CelViewsService;

	/** Alias of `Views` filled by `GetServices`. */
	ViewsService?: CelViewsService;

	/** Output service (`IOutputService`). */
	Output?: CelOutputService;

	/** Alias of `Output` filled by `GetServices`. */
	OutputService?: CelOutputService;

	/** Output channel registry (`IOutputChannelRegistry`), when exposed. */
	OutputChannelRegistry?: CelOutputChannelRegistry;

	/** Resource decorations service (`IDecorationsService`), when exposed. */
	Decorations?: CelDecorationsService;

	/** Alias of `Decorations` filled by `GetServices`. */
	DecorationsService?: CelDecorationsService;

	/** Quick input service (`IQuickInputService`), when exposed. */
	QuickInput?: unknown;

	/** Alias of `QuickInput` filled by `GetServices`. */
	QuickInputService?: unknown;

	/** Progress service (`IProgressService`), when exposed. */
	Progress?: unknown;

	/** Alias of `Progress` filled by `GetServices`. */
	ProgressService?: unknown;

	/** Editor service (`IEditorService`), when exposed. */
	Editor?: unknown;

	/** Alias of `Editor` filled by `GetServices`. */
	EditorService?: unknown;

	/** Alias of `Commands` filled by `GetServices`. */
	CommandService?: unknown;

	/** SCM service (`ISCMService`), when exposed. */
	SCM?: unknown;

	/** Alias of `SCM` filled by `GetServices`. */
	SCMService?: unknown;

	/** Test service (`ITestService`), when exposed. */
	TestService?: unknown;

	/** Alias of `TestService` filled by `GetServices`. */
	Tests?: unknown;

	/** Look up a tree view by view id. */
	TreeViewByViewID?: (viewId: string) => CelTreeView | null;

	/** URI class. */
	URI?: CelURICtor;
}

/** Canonical aliases filled into the exposed bag when the accessor only exposes the short key. */
const ServiceAliases: Readonly<Record<string, string>> = {

	CommandService: "Commands",

	DecorationsService: "Decorations",

	EditorService: "Editor",

	OutputService: "Output",

	ProgressService: "Progress",

	QuickInputService: "QuickInput",

	SCMService: "SCM",

	Tests: "TestService",

	ViewsService: "Views",
};

/** Read `window.__CEL_SERVICES__`, or `null` when `window` is absent or nothing is exposed. */
function GetServices(): CelServices | null {

	// SSR safety: `window` is undefined during Astro's pre-render
	// pass. Returning `null` lets every caller keep its existing
	// `if (!Services) return;` early-return contract.
	try {
		if (typeof window === "undefined") return null;
	} catch {
		return null;
	}

	let Bag: Record<string, unknown> | undefined;

	try {
		Bag = ReadCelService();
	} catch {
		return null;
	}

	if (!Bag) return null;

	// Fill canonical aliases non-destructively: an accessor that exposes
	// only `Views`/`Output`/`QuickInput` still answers `ViewsService`,
	// `OutputService`, `QuickInputService`, ... for bridge modules that use
	// the full service name. Existing keys always win.
	try {
		for (const [Alias, Source] of Object.entries(ServiceAliases)) {
			if (Alias === Source) continue;

			if (Bag[Alias] === undefined && Bag[Source] !== undefined) {
				Bag[Alias] = Bag[Source];
			}
		}
	} catch {
		/* frozen/odd bag - the raw keys are still returned */
	}

	return Bag as CelServices;
}

// ============================================================================
// Tree-view drag/drop (ITreeView.dragAndDropController)
// ============================================================================

/** Options Cocoon sends with `$registerTreeViewDataProvider`, forwarded on `sky://tree-view/create`. */
interface CelTreeViewOptions {

	/** Mime types the extension accepts on drop. */
	dropMimeTypes?: unknown;

	/** Mime types the extension provides on drag. */
	dragMimeTypes?: unknown;

	/** Whether the extension provides `handleDrag`. */
	hasHandleDrag?: unknown;

	/** Whether the extension provides `handleDrop`. */
	hasHandleDrop?: unknown;

	/** Toolbar collapse-all flag. */
	showCollapseAll?: unknown;

	/** Multi-select flag. */
	canSelectMany?: unknown;

	/** Extension-managed checkbox flag. */
	manuallyManageCheckboxes?: unknown;
}

/** The subset of `ITreeViewDragAndDropController` the bridge implements. */
interface CelTreeViewDragAndDropController {

	/** Mime types the extension accepts on drop. */
	readonly dropMimeTypes: string[];

	/** Mime types the extension provides on drag. */
	readonly dragMimeTypes: string[];

	/** Ask Cocoon's ext host for the drag payload. */
	handleDrag(
		sourceTreeItemHandles: string[],

		operationUuid: string,

		token: unknown,
	): Promise<unknown>;

	/** Tell Cocoon the drag operation ended. */
	handleDragEnd?(operationUuid: string): void;

	/** Forward the drop payload to Cocoon's ext host. */
	handleDrop(
		dataTransfer: unknown,

		target: { handle?: string } | undefined,

		token: unknown,

		operationUuid?: string,

		sourceTreeId?: string,

		sourceTreeItemHandles?: string[],
	): Promise<void>;
}

/** Mime type carrying a newline-separated URI list. */
const URIListMIME = "text/uri-list";

/** Monotonic request id for `$handleDrop` file-data correlation. */
let TreeViewDropRequestID = 0;

/**
 * Drop files retained for the reverse `$resolveDropFileData` path:
 * `requestId` -> `{ ViewID, Files: dataItemId -> asFile() result }`.
 *
 * The vanilla main-thread `DataTransferFileCache` keeps each `asFile()` result
 * alive for the duration of `$handleDrop`; Sky mirrors that lifetime so the
 * ext host can pull the bytes back through `sky://tree-view/resolveDropFileData`
 * while the extension's `onDrop` handler runs. The entry is deleted when the
 * `tree.handleDrop` request settles.
 */
const TreeViewDropFiles = new Map<
	number,

	{ ViewID: string; Files: Map<string, any> }

>();

/** Base64-encode a byte view without relying on Node's `Buffer` in the webview. */
const EncodeBase64 = (Bytes: Uint8Array): string => {

	try {
		return EncodeBytesBase64(Bytes);
	} catch {
		return "";
	}
};

/**
 * Resolve the bytes of one retained drop file for a
 * `sky://tree-view/resolveDropFileData` request. Returns `{ buffer: base64 }`
 * or `null` when the request, view or file is unknown or the file cannot be
 * read.
 */
const ResolveTreeViewDropFile = async (
	Body: any,
): Promise<{ buffer: string } | null> => {

	const DestinationViewID = String(
		Body?.destinationViewId ?? Body?.viewId ?? "",
	);

	const RequestID = Number(Body?.requestId ?? Body?.requestID);

	const DataItemID = String(
		Body?.dataItemId ?? Body?.dataItemID ?? Body?.dataId ?? "",
	);

	if (!Number.isFinite(RequestID) || !DataItemID) return null;

	const Entry = TreeViewDropFiles.get(RequestID);

	if (!Entry) return null;

	if (
		DestinationViewID &&
		Entry.ViewID &&
		Entry.ViewID !== DestinationViewID
	) {
		return null;
	}

	const File = Entry.Files.get(DataItemID);

	if (!File) return null;

	let Raw: unknown;

	try {
		Raw = typeof File.data === "function" ? await File.data() : undefined;
	} catch {
		return null;
	}

	let Bytes: Uint8Array;

	if (Raw instanceof Uint8Array) {
		Bytes = Raw;
	} else if (Raw instanceof ArrayBuffer) {
		Bytes = new Uint8Array(Raw);
	} else if (ArrayBuffer.isView(Raw)) {
		Bytes = new Uint8Array(Raw.buffer, Raw.byteOffset, Raw.byteLength);
	} else if (Array.isArray(Raw)) {
		Bytes = Uint8Array.from(Raw as number[]);
	} else {
		return null;
	}

	return { buffer: EncodeBase64(Bytes) };
};

/**
 * Convert the workbench's `VSDataTransfer` (an iterable of `[mime, item]`)
 * into the `DataTransferDTO` the ext host expects. File payloads carry
 * `fileData`; each `asFile()` result is retained under `RequestID` and its
 * `fileData.id` so the reverse `$resolveDropFileData` path can read its bytes.
 */
const ToDataTransferDTO = async (
	Transfer: any,

	RequestID: number,

	ViewID: string,
): Promise<{ items: Array<[string, Record<string, unknown>]> }> => {

	const Items: Array<[string, Record<string, unknown>]> = [];

	if (!Transfer || typeof Transfer[Symbol.iterator] !== "function") {
		return { items: Items };
	}

	try {
		for (const Entry of Transfer) {
			if (!Array.isArray(Entry) || Entry.length < 2) continue;

			const Type = String(Entry[0] ?? "");

			const Item = (Entry[1] ?? {}) as any;

			let AsString = "";

			try {
				AsString =
					typeof Item.asString === "function"
						? String(await Item.asString())

						: String(Item.value ?? "");
			} catch {
				AsString = "";
			}

			let FileData: unknown;

			try {
				const File =
					typeof Item.asFile === "function"
						? Item.asFile()

						: undefined;

				if (File) {
					const DataItemID = String(File.id ?? Item.id ?? "");

					FileData = {
						id: DataItemID,

						name: String(File.name ?? ""),

						uri: File.uri,
					};

					if (DataItemID) {
						let Bucket = TreeViewDropFiles.get(RequestID);

						if (!Bucket) {
							Bucket = { Files: new Map(), ViewID };

							TreeViewDropFiles.set(RequestID, Bucket);
						}

						Bucket.Files.set(DataItemID, File);
					}
				}
			} catch {
				/* a throwing asFile() degrades to a plain string item */
			}

			const DTO: Record<string, unknown> = {
				asString: AsString,

				fileData: FileData,

				id: String(Item.id ?? `${Type}-${Items.length}`),
			};

			if (Type.toLowerCase() === URIListMIME) {
				DTO["uriListData"] = AsString.split(/\r?\n/).filter(
					(Line) => Line.length > 0 && !Line.startsWith("#"),
				);
			}

			Items.push([Type, DTO]);
		}
	} catch {
		/* malformed transfer - return what was collected */
	}

	return { items: Items };
};

/**
 * Build the minimal `VSDataTransfer`-shaped value the workbench iterates
 * after `handleDrag`. Entries carry `asString`/`asFile` so a later drop can
 * be converted back into a `DataTransferDTO`.
 */
const FromDataTransferDTO = (DTO: any): any => {

	const Entries: Array<[string, any]> = [];

	const Items: unknown[] = Array.isArray(DTO?.items) ? DTO.items : [];

	for (const Entry of Items) {
		if (!Array.isArray(Entry) || Entry.length < 2) continue;

		const Type = String(Entry[0] ?? "");

		const Item = (Entry[1] ?? {}) as any;

		const AsString = String(Item.asString ?? "");

		Entries.push([
			Type,

			{
				asFile: () => undefined,

				asString: async () => AsString,

				id: Item.id,

				value: AsString,
			},
		]);
	}

	const Lower = new Map(
		Entries.map(([Type, Item]) => [Type.toLowerCase(), Item]),
	);

	return {
		get: (Mime: string) => Lower.get(String(Mime).toLowerCase()),

		has: (Mime: string) => Lower.has(String(Mime).toLowerCase()),

		matches: (Pattern: string) => Lower.has(String(Pattern).toLowerCase()),

		get size() {
			return Entries.length;
		},

		[Symbol.iterator]: () => Entries[Symbol.iterator](),
	};
};

/** Build the controller that relays workbench drag/drop to Cocoon's `ExtHostTreeViews`. */
const CreateTreeViewDragAndDropController = (
	ViewID: string,

	Options: CelTreeViewOptions,
): CelTreeViewDragAndDropController => {

	return {
		dragMimeTypes: Array.isArray(Options.dragMimeTypes)

			? Options.dragMimeTypes.map(String)

			: [],

		dropMimeTypes: Array.isArray(Options.dropMimeTypes)

			? Options.dropMimeTypes.map(String)

			: [],

		async handleDrag(Handles, OperationUuid) {
			try {
				const DTO = await invoke("MountainIPCInvoke", {
					method: Channel.CocoonRequest,

					params: [
						"tree.handleDrag",

						{
							operationUuid: OperationUuid,

							sourceTreeItemHandles: Handles,

							sourceViewId: ViewID,
						},
					],
				});

				return DTO ? FromDataTransferDTO(DTO) : undefined;
			} catch {
				return undefined;
			}
		},

		handleDragEnd(OperationUuid) {
			void invoke("MountainIPCInvoke", {
				method: Channel.CocoonNotify,

				params: [
					"tree.releaseDragOperation",
					{ operationUuid: OperationUuid },
				],
			}).catch(() => {});
		},

		async handleDrop(
			Transfer,

			Target,

			_Token,

			OperationUuid,

			SourceTreeID,

			SourceTreeItemHandles,
		) {
			let RequestID = 0;

			try {
				TreeViewDropRequestID += 1;

				RequestID = TreeViewDropRequestID;

				const DTO = await ToDataTransferDTO(
					Transfer,

					RequestID,

					ViewID,
				);

				await invoke("MountainIPCInvoke", {
					method: Channel.CocoonRequest,

					params: [
						"tree.handleDrop",

						{
							destinationViewId: ViewID,

							operationUuid: OperationUuid,

							requestId: RequestID,

							sourceTreeItemHandles: SourceTreeItemHandles,

							sourceViewId: SourceTreeID,

							targetHandle: Target?.handle,

							treeDataTransfer: DTO,
						},
					],
				});
			} catch {
				/* drop failures must not escape into the workbench DnD loop */
			} finally {
				if (RequestID > 0) TreeViewDropFiles.delete(RequestID);
			}
		},
	};
};

/**
 * DOM half of the tree-view bridge: `cel:tree-view:create` carries the
 * `$registerTreeViewDataProvider` options (`{ viewId, options }`, or
 * `{ views: [...] }` in a batch). The dedicated `InstallTreeView` installer
 * attaches the data provider; this listener attaches the drag/drop controller
 * and the toolbar/selection options before that provider is set, and clears
 * the controller on `cel:tree-view:dispose`.
 */
export const InstallTreeViewDOM = (): (() => void) => {

	if (typeof document === "undefined") return () => {};

	/** Create options whose view was not resolvable yet, retried until it is. */
	const PendingOptions = CreateKeyedRetryQueue<CelTreeViewOptions>({
		Events: [SERVICES_READY_EVENT],

		TryApply: (ViewID, Options) => ApplyTreeViewOptions(ViewID, Options),
	});

	/**
	 * Applies one create payload's toolbar/selection flags and drag/drop
	 * controller to the live tree view. Returns false while the view is absent.
	 */
	const ApplyTreeViewOptions = (
		ViewID: string,

		Options: CelTreeViewOptions,
	): boolean => {
		const TreeView = GetServices()?.TreeViewByViewID?.(ViewID);

		if (!TreeView) return false;

		try {
			if (typeof Options.showCollapseAll === "boolean") {
				TreeView.showCollapseAllAction = Options.showCollapseAll;
			}

			if (typeof Options.canSelectMany === "boolean") {
				TreeView.canSelectMany = Options.canSelectMany;
			}

			if (typeof Options.manuallyManageCheckboxes === "boolean") {
				TreeView.manuallyManageCheckboxes =
					Options.manuallyManageCheckboxes;
			}
		} catch {
			/* view may already be initialized with its defaults */
		}

		if (
			Options.hasHandleDrag === true ||
			Options.hasHandleDrop === true ||
			(Array.isArray(Options.dragMimeTypes) ? Options.dragMimeTypes : [])
				.length > 0 ||
			(Array.isArray(Options.dropMimeTypes) ? Options.dropMimeTypes : [])
				.length > 0
		) {
			try {
				TreeView.dragAndDropController =
					CreateTreeViewDragAndDropController(ViewID, Options);
			} catch {
				/* controller setter may throw on a torn-down view */
			}
		}

		return true;
	};

	const OnCreate = (Event: Event): void => {
		try {
			const Detail = (Event as CustomEvent).detail as any;

			const Entries: any[] = Array.isArray(Detail?.views)

				? Detail.views
				: [Detail];

			for (const Entry of Entries) {
				const ViewID = String(Entry?.viewId ?? "");

				if (!ViewID) continue;

				const Options = (Entry?.options ?? {}) as CelTreeViewOptions;

				if (!ApplyTreeViewOptions(ViewID, Options)) {
					PendingOptions.Set(ViewID, Options);
				} else {
					PendingOptions.Delete(ViewID);
				}
			}
		} catch {
			/* never throw from a DOM listener */
		}
	};

	const OnDispose = (Event: Event): void => {
		try {
			const Detail = (Event as CustomEvent).detail as
				{ viewId?: string } | undefined;

			const ViewID = String(Detail?.viewId ?? "");

			if (!ViewID) return;

			PendingOptions.Delete(ViewID);

			const TreeView = GetServices()?.TreeViewByViewID?.(ViewID);

			if (TreeView && TreeView.dragAndDropController !== undefined) {
				try {
					TreeView.dragAndDropController = undefined;
				} catch {
					/* view already disposed */
				}
			}
		} catch {
			/* swallow */
		}
	};

	document.addEventListener("cel:tree-view:create", OnCreate);

	document.addEventListener("cel:tree-view:dispose", OnDispose);

	return () => {
		PendingOptions.Dispose();

		document.removeEventListener("cel:tree-view:create", OnCreate);

		document.removeEventListener("cel:tree-view:dispose", OnDispose);
	};
};

// ============================================================================
// Output channel live creation
// ============================================================================

/** Output channel ids already registered with the exposed registry. */
const RegisteredOutputChannels = new Set<string>();

/**
 * Register `<ID>` with `IOutputChannelRegistry` (when exposed) so
 * `IOutputService.getChannel(<ID>)` materialises the live channel that
 * `sky://output/append` writes to. A missing registry leaves the in-memory
 * buffer as the only sink; the next call retries registration.
 */
const EnsureOutputChannel = (ID: string, Name?: string): void => {

	if (!ID) return;

	const Services = GetServices();

	const Registry = Services?.OutputChannelRegistry;

	if (Registry?.registerChannel && !RegisteredOutputChannels.has(ID)) {
		try {
			Registry.registerChannel({
				id: ID,

				label: Name ?? ID,

				log: false,
			});

			RegisteredOutputChannels.add(ID);
		} catch {
			/* duplicate registration or a torn-down registry */
		}
	}

	try {
		Services?.Output?.getChannel?.(ID);
	} catch {
		/* output service may not be live yet */
	}
};

// One-shot diagnostic probe of `__CEL_SERVICES__` shape; implementation
// in `Bridge/ProbeServices.ts`. Wires itself onto `cel:services-ready`
// (or fires immediately if services are already ready). Hydrated at
// idle time from `_InstallSkyBridgeOnce` so the diagnostics-only chunk
// stays off the boot waterfall.
const InstallProbeServices = async (): Promise<void> => {

	(await import("../ProbeServices.js")).default(
		() => GetServices() as Record<string, unknown> | null,
	);
};

// ============================================================================
// URI helpers for command arguments
// ============================================================================
//
// Stock VS Code commands like `vscode.open` accept either a real `URI`
// instance OR a `URIComponents` POJO with `$mid:1` (the workbench's
// `URI.revive(...)` lifts those at the boundary). The real class is
// preferred when available because:
//
//   1. In-process consumers (search dedup Map, command palette quick
//      pick) call `uri.with(...)` / `uri.toString()` directly without
//      going through `revive`.
//   2. Round-tripping a real URI through serialisation is loss-free,
//      while a POJO has to be rebuilt by every consumer.
//
// `BuildOpenArg` accepts whatever the caller gives us (string,
// pre-built URI instance, plain UriComponents, or a workspace-folder
// shape with `.uri` nested) and produces a real URI when the bundled
// class is available. Fallback POJO retains `$mid:1` so the few code
// paths that DO call `revive` still work.
// `BuildOpenArg` lives in `Bridge/BuildOpenArg.ts`. Bridge.ts hydrates
// the helper inside `_InstallSkyBridgeOnce` (it requires
// `__CEL_SERVICES__.URI` which is only populated after the workbench's
// `web.main.js` runs `ExposeAccessor`). The local symbol below is a
// pass-through until install-time hydration replaces it.
let BuildOpenArg: (Source: unknown) => unknown = (S) => S;

// `OutputChannels` map + `GetOrCreateChannel` live in
// `Bridge/OutputChannels.ts`. Bridge.ts hydrates the helper inside
// `_InstallSkyBridgeOnce`; the local symbols below are install-time
// placeholders until hydration replaces them.
let OutputChannels = new Map<string, string[]>();

/** Return the output channel buffer for `<ID>`, creating it when absent. */
let GetOrCreateChannel: (ID: string, Name?: string) => string[] = (ID) => {

	if (!OutputChannels.has(ID)) OutputChannels.set(ID, []);

	return OutputChannels.get(ID)!;
};

// ============================================================================
// Status bar bridge (delegated - stock workbench renders the bar)
// ============================================================================
//
// Stock VS Code's workbench owns the `.statusbar` DOM and its
// `StatusbarService` renders the native items (language mode, line/col,
// encoding, EOL, etc.). No DOM fallback bar is created here: a
// `position:fixed; bottom:0; z-index:9999` bar overlaid the native one and
// hid the default VS Code status bar. Extension-contributed items are
// wired through `IStatusbarService` by `Bridge/InstallStatusbar.ts`.

// Progress + Notification DOM bridges live in `Bridge/Progress.ts` and
// `Bridge/Notification.ts`. `_InstallSkyBridgeOnce` instantiates the
// factories and binds the three Progress operations + the single
// Notification operation into local symbols for the sub-installers.

// ============================================================================
// Main bridge initialisation
// ============================================================================

/** Whether the bridge has finished installing (or was skipped). */
let _SkyBridgeInstalled = false;

/** The in-flight install, shared by concurrent callers. */
let _SkyBridgeInstallPromise: Promise<void> | null = null;

/**
 * DOM mirrors for channels whose dedicated installer does not dispatch a
 * `cel:*` CustomEvent itself. These were previously double-registered in
 * `InstallFanOut`; the dedicated installer owns the Tauri listener now and
 * `Register` dispatches the mirror beside it so the one-owner rule keeps the
 * DOM event without a second listener.
 */
const DOMMirrorChannels: Readonly<Record<string, string>> = {

	[SkyEvent.DiagnosticsChanged]: "cel:diagnostics:changed",

	[SkyEvent.EditorApplyEdits]: "cel:editor:applyEdits",

	[SkyEvent.EditorOpenDocument]: "cel:editor:openDocument",

	[SkyEvent.EditorSaveAll]: "cel:editor:saveAll",

	[SkyEvent.OutputReplace]: "cel:output:replace",

	[SkyEvent.StatusBarDispose]: "cel:statusbar:dispose",

	[SkyEvent.StatusBarDisposeEntry]: "cel:statusbar:dispose-entry",

	[SkyEvent.StatusBarSetEntry]: "cel:statusbar:set-entry",
};

/**
 * Whether Land's customisations are disabled. True when `Disable` is
 * `"true"`, `true` or `"1"` in `import.meta.env` (Vite define from Sky's
 * `astro.config.ts`), or `"1"` / `"true"` in `localStorage`.
 */
const ResolveLandDisabled = (): boolean => {

	try {
		// Static dotted read so Vite's `import.meta.env.Disable` define folds.
		if (typeof import.meta.env === "object") {
			const Flag = import.meta.env.Disable;

			if (Flag === "true" || Flag === true || Flag === "1") return true;
		}
	} catch {
		/* no-op */
	}

	try {
		if (typeof localStorage !== "undefined") {
			const Stored = localStorage.getItem("Disable");

			if (Stored === "1" || Stored === "true") return true;
		}
	} catch {
		/* no-op */
	}

	return false;
};

/**
 * Install all `sky://` event listeners. Call this after the VS Code
 * workbench has loaded (so `__CEL_WORKBENCH__` is available).
 *
 * Idempotent: multiple calls (Astro view-transition, Tauri webview reload,
 * dev HMR re-import) attach the listener set once, and concurrent calls
 * share the in-flight install.
 */
export default async function InstallSkyBridge(): Promise<void> {

	if (ResolveLandDisabled()) {
		try {
			if (typeof process !== "undefined" && process.stdout) {
				process.stdout.write(
					"[SkyBridge] Disable=true: Land bridges SKIPPED (no sky://* listeners registered, no command/scm/webview handlers wired)\n",
				);
			}
		} catch {
			/* no-op */
		}

		_SkyBridgeInstalled = true;

		return;
	}

	if (_SkyBridgeInstalled) {
		return;
	}

	if (_SkyBridgeInstallPromise) {
		return _SkyBridgeInstallPromise;
	}

	_SkyBridgeInstallPromise = (async () => {
		try {
			await _InstallSkyBridgeOnce();

			_SkyBridgeInstalled = true;
		} finally {
			_SkyBridgeInstallPromise = null;
		}
	})();

	return _SkyBridgeInstallPromise;
}

/**
 * One install pass: hydrate the extracted bridge modules, run every
 * sub-installer through `RunInstaller`, register the tree-view and native
 * listeners, install the cleanup hook, then replay buffered events when the
 * bridge is complete.
 */
async function _InstallSkyBridgeOnce(): Promise<void> {

	const Cleanups: Array<() => void> = [];

	// Tree-view DOM half: the `cel:tree-view:create` payload carries the
	// `$registerTreeViewDataProvider` options (drag/drop mime types,
	// hasHandleDrag/hasHandleDrop, toolbar flags). Install this listener
	// before the sub-installers so it runs before `InstallTreeView`'s
	// listener and the controller/options are set before the data provider.
	Cleanups.push(InstallTreeViewDOM());

	// Drop-file bytes live only while their `tree.handleDrop` request runs;
	// clear any entry left by an interrupted drop when the bridge tears down.
	Cleanups.push(() => TreeViewDropFiles.clear());

	// Output-channel descriptors and buffers are bridge-session state: clear the
	// registry and reset the hydrated buffer map when the bridge tears down.
	Cleanups.push(() => {
		RegisteredOutputChannels.clear();

		OutputChannels.clear();

		OutputChannels = new Map<string, string[]>();
	});

	// Release every shared service-readiness gate (timers, queued payloads and
	// ready-event listeners) when the bridge tears down.
	Cleanups.push(() => DisposeServiceGates());

	// Diagnostics-only modules (consumer tracking + services probe) are
	// deferred to idle time so their chunks never sit on the boot
	// waterfall.
	{
		const InstallDiagnosticsProbes = (): void => {
			void InstallCelDispatchTracking().catch(() => {});

			void InstallProbeServices().catch(() => {});
		};

		if (typeof requestIdleCallback === "function") {
			requestIdleCallback(() => InstallDiagnosticsProbes());
		} else {
			ScheduleTimeout(SystemClock, InstallDiagnosticsProbes, 0);
		}
	}

	// Hydrate the extracted DOM-bridge factories concurrently. Progress
	// returns a closure-bound bag, Notification a single function; the
	// local symbol names stay identical to the pre-extraction shape so
	// every downstream call site reads unchanged. `ApplyHTMLToWebView`
	// is needed by `InstallWebView`; the module also stashes itself on
	// `globalThis.__CEL_WEBVIEW_APPLY_HTML__` so the webview resolve
	// callback (which runs later, inside the workbench) can still find it.
	const [Progress, ShowNotification, Build, Output, ApplyHTMLToWebView] =
		await Promise.all([
			(async () => (await import("../Progress.js")).default())(),

			(async () =>
				(await import("../Notification.js")).default(GetWorkbench))(),

			(async () => (await import("../BuildOpenArg.js")).default)(),

			(async () => (await import("../OutputChannels.js")).default())(),

			(async () => (await import("../ApplyHTMLToWebView.js")).default)(),
		]);

	const ShowProgress = Progress.Show;

	const UpdateProgress = Progress.Update;

	const DismissProgress = Progress.Dismiss;

	BuildOpenArg = (Source: unknown) => Build(GetServices, Source);

	OutputChannels = Output.Channels;

	// Wrap the in-memory buffer helper so creating a channel also registers
	// its descriptor with `IOutputChannelRegistry` (when exposed) and asks
	// `IOutputService` to materialise the live channel. `sky://output/append`
	// (InstallEditorAndOutput) then paints into the real Output panel.
	const BaseGetOrCreateChannel = Output.GetOrCreate;

	GetOrCreateChannel = (ID: string, Name?: string) => {
		EnsureOutputChannel(ID, Name);

		return BaseGetOrCreateChannel(ID, Name);
	};

	// Channels and installers that failed to come up. The replay drain at the
	// end of this function must not run against an incomplete consumer set:
	// replaying into a partial bridge delivers events to listeners that were
	// never installed, and reports success while doing it.
	const FailedChannels: string[] = [];

	const FailedInstallers: string[] = [];

	// Retry handles for wiring that failed during the first pass: failed
	// channels keep their attach closure, failed installers keep their thunk.
	// Both are retried together on a bounded 250 ms timer (40 attempts) and the
	// replay drain runs once the consumer set is complete.
	const ChannelRetries = new Map<string, () => Promise<void>>();

	const InstallerRuns = new Map<string, () => Promise<unknown>>();

	const MAX_WIRING_RETRIES = 40;

	const WIRING_RETRY_DELAY_MS =
		ResolveOperationClass("Bridge.WiringRetry").RetryMilliseconds;

	let WiringRetriesLeft = MAX_WIRING_RETRIES;

	let WiringRetryTimer: Timer | undefined;

	let Replayed = false;

	// One listener per channel: the first registration in this install pass
	// owns the channel; later duplicates (e.g. a channel also listed in
	// InstallFanOut or in two dedicated installers) are reported and skipped
	// so a payload is never handled twice.
	const RegisteredChannels = new Set<string>();

	const Register = async (
		Channel: string,

		Handler: (Payload: any) => void,
	) => {
		if (RegisteredChannels.has(Channel)) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`duplicate registration ignored for ${Channel} (one owner per channel)`,

				{
					Source: "Function/InstallSkyBridge.ts:1455",
					Tag: "sky-bridge",
				},
			);

			return;
		}

		// Centralized try/catch wrapper: a single bad handler must not
		// crash the Tauri listener loop, which would silently
		// disconnect future events on the same channel. Stock VS
		// Code's Emitter wraps each subscriber's call in a try/catch
		// for the same reason - one buggy listener should never
		// silence its peers.
		const MirrorEvent = DOMMirrorChannels[Channel];

		const SafeHandler = (Payload: any): void => {
			// Dev-only W3C trace-context ingress: register a `_traceparent`
			// carried by a Mountain event (stripping it before the handler sees
			// the payload) so later Sky→Mountain calls can continue the trace.
			const CleanPayload = ConsumeTraceparent(Payload);

			try {
				Handler(CleanPayload);
			} catch (HandlerError) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeHandlerFailed,

					`handler for ${Channel} threw: ${HandlerError instanceof Error ? HandlerError.message : String(HandlerError)}`,

					{
						Source: "Function/InstallSkyBridge.ts:1481",
						Tag: "sky-bridge",
					},
				);
			}

			// The DOM mirror is independent of the workbench handler: a
			// throwing service call must not silence the `cel:*` event (and
			// vice versa). A mirror failure is swallowed.
			if (MirrorEvent) {
				try {
					Relay(MirrorEvent, CleanPayload);
				} catch {
					/* DOM mirror is best-effort */
				}
			}
		};

		const Attach = async (): Promise<void> => {
			RegisteredChannels.add(Channel);

			try {
				Cleanups.push(
					await Renderer.Listen<any>(Channel, (Event) =>
						SafeHandler(Event.payload),
					),
				);

				const FailedAt = FailedChannels.indexOf(Channel);

				if (FailedAt !== -1) FailedChannels.splice(FailedAt, 1);
			} catch (RegisterError) {
				// Tauri's `listen()` can reject if the IPC bridge is torn
				// down mid-install (e.g. window closing during boot). Log
				// and continue - the rest of the bridge install must
				// still complete so other channels work. The failure is
				// recorded so the replay gate can refuse an incomplete set
				// and the bounded retry loop can re-attach the channel.
				RecordDiagnostic(
					DiagnosticEvent.BridgeListenerRegisterFailed,

					`failed to register listener for ${Channel}: ${RegisterError instanceof Error ? RegisterError.message : String(RegisterError)}`,

					{
						Source: "Function/InstallSkyBridge.ts:1520",
						Tag: "sky-bridge",
					},
				);

				if (!FailedChannels.includes(Channel)) {
					FailedChannels.push(Channel);
				}

				RegisteredChannels.delete(Channel);

				throw RegisterError;
			}
		};

		ChannelRetries.set(Channel, Attach);

		try {
			await Attach();
		} catch {
			/* already logged and recorded for retry */
		}
	};

	// Resolve one UI request via Mountain's `ResolveUIRequest` Tauri command
	// (registered in CommandRegister). Mountain emits
	// `sky://ui/show-message-request`, `sky://input-box/show` and
	// `sky://quickpick/show` with shape `{ RequestIdentifier, Payload }` and
	// waits on a oneshot keyed by RequestIdentifier; the reply must carry the
	// exact same identifier.
	// Declared here so every listener below can reference it.
	const ResolveUIRequest = (
		RequestIdentifier: string,

		Result: unknown,
	): Promise<void> =>
		invoke<void>("ResolveUIRequest", {
			RequestID: RequestIdentifier,
			Result,
		}).catch((Error) => {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`ResolveUIRequest failed reqId=${RequestIdentifier} err=${Error instanceof globalThis.Error ? Error.message : String(Error)}`,

				{
					Source: "Function/InstallSkyBridge.ts:1561",
					Tag: "sky-bridge",
				},
			);
		});

	// Installer error isolation: every sub-installer thunk below runs
	// through this wrapper so one failed installer logs its name and the
	// rest of the batch still completes.
	const AttemptInstaller = async (
		Name: string,

		Run: () => Promise<unknown>,
	): Promise<void> => {
		try {
			await Run();

			const FailedAt = FailedInstallers.indexOf(Name);

			if (FailedAt !== -1) FailedInstallers.splice(FailedAt, 1);
		} catch (InstallError) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`installer ${Name} failed: ${InstallError instanceof Error ? InstallError.message : String(InstallError)}`,

				{
					Source: "Function/InstallSkyBridge.ts:1583",
					Tag: "sky-bridge",
				},
			);

			if (!FailedInstallers.includes(Name)) FailedInstallers.push(Name);
		}
	};

	const RunInstaller = async (
		Name: string,

		Run: () => Promise<unknown>,
	): Promise<void> => {
		InstallerRuns.set(Name, Run);

		await AttemptInstaller(Name, Run);
	};

	// ---- Tree view reveal ----
	// Extension calls `treeView.reveal(element)` → Mountain emits this →
	// Sky opens the view, focusing it when `options.focus` is set, and
	// relays `cel:tree-view:reveal` so `InstallTreeView` scrolls to the
	// requested item. Registered before the sub-installers: the first
	// registration owns the channel (InstallSimpleRelays still lists
	// TreeViewReveal as a DOM relay; the dedupe guard skips that duplicate).
	await Register(SkyEvent.TreeViewReveal, (Payload: any) => {
		try {
			const ViewID = Payload?.viewId ?? "";

			if (!ViewID) return;

			// Open the view (makes it visible if it's collapsed)
			const ViewsService = GetServices()?.Views;

			if (typeof ViewsService?.openView === "function") {
				const Result = ViewsService.openView(
					ViewID,

					!!Payload?.options?.focus,
				);

				if (
					Result !== null &&
					Result !== undefined &&
					typeof (Result as { catch?: unknown }).catch === "function"
				) {
					(
						Result as { catch: (Handler: () => void) => unknown }
					).catch(() => {});
				}
			}
		} catch {
			/* swallow - non-fatal */
		}

		try {
			Relay("cel:tree-view:reveal", Payload);
		} catch {
			/* DOM relay is best-effort */
		}
	});

	// ---- Tree view refresh ----
	// Extension fired `_onDidChangeTreeData.fire(element)` to invalidate
	// its tree. Cocoon forwarded this through Mountain → `sky://tree-view/refresh`.
	// We use `TreeViewByViewID` to look up the workbench's `ITreeView` and
	// call its `refresh(element)` method - that triggers a fresh
	// `getChildren()` round-trip back to the extension.
	//
	// Element identity isn't preserved across the IPC boundary, so the
	// listener always issues a full refresh (`refresh()` with no element);
	// element-specific refreshes degrade to that same full refresh.
	await Register(SkyEvent.TreeViewRefresh, (Payload: any) => {
		try {
			const ViewID = Payload?.viewId ?? "";

			if (!ViewID) return;

			const TreeView = GetServices()?.TreeViewByViewID?.(ViewID);

			if (TreeView && typeof TreeView.refresh === "function") {
				try {
					// `ITreeView.refresh(elements?)`: passing undefined
					// refreshes the entire tree. Element-by-element refresh
					// requires cross-process element identity (TreeItemDTO
					// → element), which we don't currently round-trip.
					void TreeView.refresh();
				} catch {
					/* refresh can fail mid-shutdown - swallow */
				}
			}
		} catch {
			/* swallow */
		}

		try {
			Relay("cel:tree-view:refresh", Payload);
		} catch {
			/* DOM mirror is best-effort */
		}
	});

	// ---- Tree view drop-file data ----
	// The vanilla ext host asks for the bytes behind a `DataTransferFile`
	// through `MainThreadTreeViewsShape/$resolveDropFileData`. Cocoon relays
	// that to Mountain, which forwards it here as a UI request. `handleDrop`
	// retained each `asFile()` result under the same `requestId`, so answer
	// with base64 bytes (Cocoon revives them into a `VSBuffer`) or `null`.
	await Register(
		SkyEvent.TreeViewResolveDropFileData,

		(RawPayload: any) => {
			const RequestIdentifier =
				RawPayload?.RequestIdentifier ?? RawPayload?.requestIdentifier;

			if (typeof RequestIdentifier !== "string" || !RequestIdentifier) {
				return;
			}

			const Body = RawPayload?.Payload ?? RawPayload;

			void (async () => {
				let Result: { buffer: string } | null = null;

				try {
					Result = await ResolveTreeViewDropFile(Body);
				} catch {
					Result = null;
				}

				await ResolveUIRequest(RequestIdentifier, Result);
			})();
		},
	);

	// ---- Native ----
	await Register(SkyEvent.NativeOpenExternal, (Payload: any) => {
		const url = Payload?.url;

		if (url) window.open(url, "_blank", "noopener,noreferrer");

		try {
			Relay("cel:native:openExternal", Payload);
		} catch {
			/* DOM mirror is best-effort */
		}
	});

	// The sub-installers are independent of one another - install them
	// concurrently instead of awaiting each in sequence. The one real
	// ordering dependency (InstallStatusbar's returned `SetOrUpdateEntry`
	// feeds InstallDeadChannelListeners) stays chained inside a single
	// thunk; the replay drain at the end of this function stays LAST so
	// every listener is registered before buffered events re-emit.
	await Promise.all([
		// Editor + Output bridges - implementation in
		// `Bridge/InstallEditorAndOutput.ts`. Covers the close-window
		// short-circuit, file-open / save-all / applyEdit /
		// showTextDocument round-trips, and the five output channel
		// lifecycle channels.
		RunInstaller("InstallEditorAndOutput", async () =>
			(await import("../InstallEditorAndOutput.js")).default({
				BuildOpenArg,
				GetOrCreateChannel,
				GetWorkbench,
				Invoke: invoke,
				OutputChannels,
				Register,
				ResolveUIRequest,
			}),
		),

		// ---- Status Bar ----
		// Cocoon's `vscode.window.createStatusBarItem(...)` fans via
		// `statusBar.{update,dispose}` through Mountain's StatusBarLifecycle
		// notification onto `sky://statusbar/{update,dispose}`, and
		// `setStatusBarMessage` / direct `StatusBarItem.text =` writes onto
		// `sky://statusbar/set-entry` via SetStatusBarText. Wire all three
		// into the native `IStatusbarService` exposed by the workbench
		// accessor transform, so extension-contributed items render in the
		// same `.statusbar` DOM as stock items. The DOM CustomEvent fan-out
		// (`cel:statusbar:*`) remains for any Sky-side component that
		// wants to mirror the state in a side panel.
		//
		// Statusbar bridge - implementation in `Bridge/InstallStatusbar.ts`.
		// Returns the `SetOrUpdateEntry` helper so the dead-channel
		// `sky://statusbar/create` listener (in
		// `Bridge/InstallDeadChannelListeners.ts`) can route through the
		// same `IStatusbarService.addEntry` path - which is why the two
		// installs stay ordered inside this one thunk.
		RunInstaller(
			"InstallStatusbar+InstallDeadChannelListeners",

			async () => {
				const { SetOrUpdateEntry } = await (
					await import("../InstallStatusbar.js")
				).default({ GetServices, Register });

				// Dead-channel listeners (tree-view, configuration, extensions,
				// security, statusbar, terminal-pid, debug start + register).
				// Implementation lives in
				// `Bridge/InstallDeadChannelListeners.ts`; passing the
				// install-time `Register` + `SetOrUpdateEntry` closures + the
				// module-level `GetServices` keeps the helper decoupled from
				// Bridge.ts's install-state while still wiring into the same
				// Tauri listener registry.
				await (
					await import("../InstallDeadChannelListeners.js")
				).default({
					GetServices,
					Register,
					SetOrUpdateEntry,
				});
			},
		),

		// Commands bridge - implementation in `Bridge/InstallCommands.ts`.
		// Under `__LAND_EXTHOST_NATIVE_RPC__` the installer still registers
		// `sky://command/register` / `unregister` (Mountain's command registry
		// emits them so the workbench palette sees extension commands); the
		// installer leaves fire-and-forget `sky://command/execute` payloads to
		// Rest's IPCRenderer bridge (which forwards them to `vscode:runAction`)
		// and owns the round-trip payloads (`RequestIdentifier`) itself, so
		// each request executes exactly once and awaited commands get the real
		// serialized result.
		RunInstaller("InstallCommands", async () => {
			await (
				await import("../InstallCommands.js")
			).default({
				GetServices,
				Invoke: invoke,
				Register,
				ResolveUIRequest,
			});
		}),

		// ---- Webview extensions ----
		// Implementation in `Bridge/InstallWebView.ts`. Covers
		// `sky://webview/create`, `sky://webview/set-html`,
		// `sky://webview/updateView`, `sky://webview/postMessage`,
		// `sky://webview/registerView`, `sky://webview/unregisterView`,
		// `sky://webview/registerCustomEditor`,
		// `sky://webview/unregisterCustomEditor`.
		//
		// This installer is the sole owner of `sky://webview/message`,
		// `sky://webview/post-message` and `sky://webview/dispose`: it posts
		// into the parked workbench webview and dispatches the
		// `cel:webview:*` DOM mirrors. `InstallTasksAndDecorations` no longer
		// registers those channels, so the first-owner-wins dedupe guard has
		// nothing to skip and install order cannot drop the webview handler.
		RunInstaller("InstallWebView", async () =>
			(await import("../InstallWebView.js")).default({
				ApplyHTMLToWebView,
				Invoke: invoke,
				Register,
			}),
		),

		// Tasks, decorations, workspace edits and output-channel lifecycle.
		// Webview message/post-message/dispose relays live in InstallWebView.
		RunInstaller("InstallTasksAndDecorations", async () =>
			(await import("../InstallTasksAndDecorations.js")).default({
				Register,
			}),
		),

		// ---- Search result provider (Land-native) ----
		// Implementation in `Bridge/InstallSearch.ts`. Routes Mountain's
		// `search:findFiles` / `search:findInFiles` IPC handlers into the
		// workbench's `ISearchService` so the Search viewlet shows results.
		RunInstaller("InstallSearch", async () =>
			(await import("../InstallSearch.js")).default({
				GetServices,
				Invoke: invoke,
				Register,
			}),
		),

		// ---- Tests bridge ----
		// Cocoon's `vscode.tests.createTestController(id, label)` keeps
		// controller state in `Context.ExtensionRegistry`. When test runs
		// start/end/produce results, Mountain forwards the data via
		// `sky://tests/*` channels. This bridge dispatches `cel:tests:*`
		// DOM CustomEvents and probes `ITestService` in `__CEL_SERVICES__`.
		// If `ITestService` is not exposed (e.g. an older workbench), the
		// bridge logs the gap and only dispatches DOM events. With
		// `TestService`/`Tests` exposed by `CELExposeAccessor`, the Testing
		// panel renders from the forwarded test state.
		// Implementation in `Bridge/InstallTests.ts`.
		RunInstaller("InstallTests", async () =>
			(await import("../InstallTests.js")).default({
				Register,

				RegisterCleanup: (Cleanup) => Cleanups.push(Cleanup),
			}),
		),

		// Progress + Terminal + Workspaces relays - implementation in
		// `Bridge/InstallProgressTerminalWorkSpace.ts`. Most of these are
		// thin DOM-event re-dispatchers keyed by Mountain's emit channel.
		RunInstaller("InstallProgressTerminalWorkSpace", async () =>
			(await import("../InstallProgressTerminalWorkSpace.js")).default({
				DismissProgress,
				GetWorkbench,
				Register,
				ShowProgress,
				UpdateProgress,
			}),
		),

		// ---- Notifications ----
		// Cocoon's `vscode.window.show{Information,Warning,Error}Message` routes
		// through Mountain's `Window.ShowMessage` effect which emits this event.
		// Sky re-dispatches it as `cel:notification:show` so any notification UI
		// (toast stack, status bar banner) can subscribe without needing a
		// direct Tauri listener.
		// Notification + Dialog + Lifecycle + StatusBarMessage +
		// Languages relays - implementation in `Bridge/InstallSimpleRelays.ts`.
		// All channels in this group are 1:1 DOM-event re-dispatchers; the
		// workbench's own MainThreadStatusBar already paints ephemeral
		// messages through its native path when extensions call
		// `$setStatusBarMessage`, so we don't dual-route there.
		RunInstaller("InstallSimpleRelays", async () =>
			(await import("../InstallSimpleRelays.js")).default({
				Register,
			}),
		),

		// ---- Language tokenization round-trips ----
		// Implementation in `Bridge/InstallLanguageTokenization.ts`. Forwards
		// Mountain's `sky://language/computeFullSyntaxHighlighting` and
		// `sky://language/tokensAtPosition` requests to the upstream workbench
		// `MainThreadLanguages` delegate exposed on `__CEL_SERVICES__`.
		RunInstaller("InstallLanguageTokenization", async () =>
			(await import("../InstallLanguageTokenization.js")).default({
				Register,
				ResolveUIRequest,
			}),
		),

		// Generic `sky://*` → `cel:*` fan-out for the long tail of channels
		// that need only a DOM CustomEvent dispatch + consumer-presence
		// log. Implementation in `Bridge/InstallFanOut.ts`. Channel set
		// is sourced from Wind's `SkyEvent` table (single source of truth
		// mirroring Mountain's Rust enum).
		//
		// Only channels whose sole owner is the fan-out stay here. Channels
		// with a dedicated installer are registered there and MUST NOT be
		// listed again (the dedupe guard in `Register` also refuses a
		// second listener for the same channel):
		//   - DiagnosticsChanged -> InstallDiagnostics
		//   - TreeViewCreate, StatusBarCreate -> InstallDeadChannelListeners
		//   - TreeViewRefresh, TreeViewReveal, NativeOpenExternal -> Bridge.ts
		//   - EditorApplyEdits/OpenDocument/SaveAll, OutputReplace
		//     -> InstallEditorAndOutput
		//   - StatusBarDispose/DisposeEntry/SetEntry -> InstallStatusbar
		//   - WebviewSetHTML -> InstallWebView
		RunInstaller("InstallFanOut", async () =>
			(await import("../InstallFanOut.js")).default({
				Channels: [
					SkyEvent.ThemeChange,
					SkyEvent.TreeViewDispose,
					SkyEvent.TestRegistered,
					SkyEvent.DocumentsOpen,
					SkyEvent.DocumentsSaved,
					SkyEvent.OutputReveal,
				],
				Register,
				Tracking: {
					HasConsumer: (DOMEvent) => _CelConsumers.has(DOMEvent),
					Log: (DOMEvent, HasConsumer) =>
						_CelDispatchLog(DOMEvent, HasConsumer),
				},
			}),
		),

		// ---- Diagnostics → IMarkerService bridge ----
		// Implementation in `Bridge/InstallDiagnostics.ts`. Translates
		// Mountain's `sky://diagnostics/changed` payload into
		// `IMarkerService.changeOne` calls so the editor paints squiggles
		// and the Problems panel is populated.
		RunInstaller("InstallDiagnostics", async () =>
			(await import("../InstallDiagnostics.js")).default({
				GetServices,
				Invoke: invoke,
				Register,
			}),
		),

		// ---- Boot marks request/answer bridge ----
		// Implementation in `Bridge/InstallBootMarks.ts`. Answers Mountain's
		// `sky://diagnostic/get-boot-marks` request with the webview's
		// `performance.mark` entries via `diagnostic:bootMarksResponse`.
		RunInstaller("InstallBootMarks", async () =>
			(await import("../InstallBootMarks.js")).default({
				Invoke: invoke,
				Register,
			}),
		),

		// ---- Tree-view data bridge ----
		// Implementation in `Bridge/InstallTreeView.ts`. Attaches a
		// `ITreeView.dataProvider` that calls `tree:getChildren` via
		// `MountainIPCInvoke`, so extension-registered tree views render
		// in the workbench's native panel. Also wires `cel:tree-view:*`
		// DOM event listeners for refresh and dispose.
		RunInstaller("InstallTreeView", async () => {
			if (typeof document === "undefined") return;

			await (
				await import("../InstallTreeView.js")
			).default({ GetServices, Invoke: invoke });
		}),

		// Debug + custom-editor channel relays - implementation in
		// `Bridge/InstallDebug.ts`. All nine channels are pure DOM-event
		// re-dispatchers; the workbench's own IDebugService /
		// ICustomEditorService handle the underlying flows through stock
		// VS Code internals.
		RunInstaller("InstallDebug", async () =>
			(await import("../InstallDebug.js")).default({
				GetServices,
				Register,
			}),
		),

		// ---- Editor operations ----
		// Implementation in `Bridge/InstallEditorOperations.ts`. Covers
		// `sky://decoration/set-ranges`, `sky://editor/apply-text-edits`,
		// active-editor/selection push, and `sky://editor/revealRange`.
		RunInstaller("InstallEditorOperations", async () =>
			(await import("../InstallEditorOperations.js")).default({
				GetServices,
				Invoke: invoke,
				Register,
			}),
		),

		// ---- UI dialogs / notifications ----
		// Implementation in `Bridge/InstallUIRequests.ts`. Handles
		// `sky://ui/show-message-request`, `sky://input-box/show` and
		// `sky://quickpick/show`; the input-box and quick-pick channels
		// replace the dead `sky://ui/show-*-request` listeners.
		RunInstaller("InstallUIRequests", async () =>
			(await import("../InstallUIRequests.js")).default({
				Register,
				ResolveUIRequest,
				ShowNotification,
			}),
		),

		// ---- Comments mirror ----
		// Implementation in `Bridge/InstallComments.ts`. Mirrors Mountain's
		// `sky://comments/threads-changed` snapshots, fans out
		// `cel:comments:threads-changed`, and paints the workbench Comments
		// viewlet through the exposed `ICommentService` (`Comment`/
		// `CommentService`); `revealThread` is forwarded as the active thread.
		RunInstaller("InstallComments", async () =>
			(await import("../InstallComments.js")).default({
				Register,

				RegisterCleanup: (Cleanup) => Cleanups.push(Cleanup),
			}),
		),

		// ---- Notebook lifecycle mirror ----
		// Implementation in `Bridge/InstallNotebooks.ts`. Mirrors Mountain's
		// `sky://notebook/opened`, `sky://notebook/closed` and
		// `sky://notebook/cell-status-bar` channels as `cel:notebook:*` DOM
		// events, binds opened notebooks to the workbench notebook services
		// (`Notebook`/`NotebookEditor`/`NotebookModelResolver` on
		// `__CEL_SERVICES__`), forwards `cel:notebook:close` to Mountain's
		// `sky:notebook:closed` close effect, and drives save
		// (`cel:notebook:save` -> `trySaveNotebook`), kernel source-action and
		// variable pulls, and renderer/kernel messages through Mountain's
		// `sky:notebook:*` IPC commands.
		RunInstaller("InstallNotebooks", async () =>
			(await import("../InstallNotebooks.js")).default({
				Register,

				RegisterCleanup: (Cleanup) => Cleanups.push(Cleanup),
			}),
		),

		// ---- Accessibility parity shim ----
		// Implementation in `Bridge/InstallAccessibility.ts`. Patches the
		// pinned upstream workbench DOM after mount: progressbar role/name,
		// getting-started list item wrappers and editor-tab action tab stops.
		// Styling overrides live in the Rest-owned workbench interactivity CSS.
		RunInstaller("InstallAccessibility", async () =>
			(await import("../InstallAccessibility.js")).default({
				RegisterCleanup: (Cleanup) => Cleanups.push(Cleanup),
			}),
		),
	]);

	// ---- Shipped icon themes ----
	// Implementation in `Bridge/InstallIconThemes.ts`. Registers the built-in
	// file/product icon theme contributions directly when the extension
	// registry is empty, so Explorer/tab file icons and product icons do not
	// depend on built-in extension discovery. Non-fatal: a failure leaves the
	// normal extension-contributed path untouched.
	void (async () => {
		try {
			await (
				await import("../InstallIconThemes.js")
			).default({ GetServices });
		} catch {
			/* non-fatal: icon themes stay on the extension-contributed path */
		}
	})();

	// ---- Inline completions (Copilot / Roo ghost text) ----
	// Registers a Land InlineCompletionsProvider with Monaco's
	// ILanguageFeaturesService that forwards requests to Mountain, which
	// forwards to Cocoon's registered
	// `vscode.languages.registerInlineCompletionItemProvider` providers.
	// The installer is invoked in every mode, but under native extension-host
	// RPC the generated ownership policy yields provider registration to the
	// stock renderer, which receives the raw
	// `MainThreadLanguageFeatures.$registerInlineCompletionsSupport` row.
	// Only non-native shells register the wildcard fallback provider.
	// Non-fatal: a failure leaves ghost text unavailable and boot unaffected.
	void (async () => {
		try {
			await (
				await import("../InstallInlineCompletions.js")
			).default({
				GetServices,
				Invoke: invoke,
				RegisterCleanup: (Cleanup) => Cleanups.push(Cleanup),
			});
		} catch {
			/* non-fatal: inline ghost text won't work but boot is unaffected */
		}
	})();

	// ---- Forwarded ports (extension tunnel providers) ----
	// Mirrors Mountain's `sky://tunnel/provider-changed` state onto the
	// workbench `ITunnelService` (`TunnelService`/`Tunnel` on
	// `__CEL_SERVICES__`). `forwardPort` forwards to Cocoon's
	// `ExtHostTunnelService.$forwardPort` through `cocoon:request`
	// `tunnel.forwardPort`, and tunnel disposal forwards
	// `ExtHostTunnelService$closeTunnel` through `cocoon:notify`. With no
	// extension tunnel provider active the workbench has no provider
	// (honest unavailable state). Non-fatal: a failure leaves forwarded
	// ports unavailable and boot unaffected.
	void (async () => {
		try {
			await (
				await import("../InstallTunnelForwarding.js")
			).default({
				GetServices,
				Invoke: invoke,
				Register,
				RegisterCleanup: (Cleanup) => Cleanups.push(Cleanup),
			});
		} catch {
			/* non-fatal: forwarded ports won't work but boot is unaffected */
		}
	})();

	// ---- Chat agents (extension chat participants) ----
	// Mirrors Mountain's `MainThread.Chat` agent registrations onto the
	// workbench `IChatAgentService` (`ChatAgentService`/`ChatAgent` on
	// `__CEL_SERVICES__`). `invoke` forwards `cocoon:request`
	// `ExtHostChatAgents2$invokeAgent`, routes `sky://chat/progress` chunks to
	// the renderer progress callback and sends the correlated `Cancel`
	// envelope when the token cancels; unregister disposes the registration.
	// With no extension chat participant the service stays empty (honest
	// no-provider state). Non-fatal: a failure leaves chat unavailable and
	// boot unaffected.
	void (async () => {
		try {
			await (
				await import("../InstallChatAgents.js")
			).default({
				GetServices,
				Invoke: invoke,
				Register,
				RegisterCleanup: (Cleanup) => Cleanups.push(Cleanup),
			});
		} catch {
			/* non-fatal: chat stays unavailable but boot is unaffected */
		}
	})();

	// ---- Language features (hover, completion, definition, ...) ----
	// Registers wildcard Monaco providers with the workbench's
	// ILanguageFeaturesService registries; each provider forwards to Mountain's
	// `language:provide*` IPC bridge, which dispatches to the Cocoon provider
	// registered through `vscode.languages.register*Provider`. The installer is
	// invoked in every mode, but under native extension-host RPC the generated
	// ownership policy yields provider registration to the stock renderer,
	// which receives the raw `MainThreadLanguageFeatures.$register*` and
	// `$emit*` rows. Only non-native shells register the wildcard fallback
	// providers. Non-fatal: a failure leaves language features unavailable and
	// boot unaffected.
	void (async () => {
		try {
			await (
				await import("../InstallLanguageFeatures.js")
			).default({
				GetServices,
				Invoke: invoke,
				RegisterCleanup: (Cleanup) => Cleanups.push(Cleanup),
			});
		} catch {
			/* non-fatal: language features won't work but boot is unaffected */
		}
	})();

	// Cleanup helper (call on Tauri window close). During `pagehide` the
	// document is being torn down, so the async fetch-based IPC transport is
	// aborted by navigation; each unlisten would warn and fall back. Tell the
	// Tauri IPC script (ipc-protocol.js) to use the synchronous postMessage
	// transport for this pass so the unlisten commands are delivered without
	// a warning per listener.
	(window as any).__CEL_SKY_BRIDGE_CLEANUP__ = () => {
		const Host = window as any;

		const Previous = Host.__LAND_FORCE_POSTMESSAGE_IPC__;

		Host.__LAND_FORCE_POSTMESSAGE_IPC__ = true;

		try {
			for (const Cleanup of Cleanups.splice(0)) {
				try {
					Cleanup();
				} catch {
					/* one failing cleanup must not skip the remaining unlistens */
				}
			}
		} finally {
			Host.__LAND_FORCE_POSTMESSAGE_IPC__ = Previous;
		}
	};

	window.addEventListener(
		"pagehide",

		() => {
			(window as any).__CEL_SKY_BRIDGE_CLEANUP__?.();
		},

		{ once: true },
	);

	// Always surface via stdout so Mountain captures it under [Cocoon stdout].
	if (typeof process !== "undefined" && process.stdout) {
		process.stdout.write(
			"[SkyBridge] All sky:// event channels registered\n",
		);
	}

	// Replay drain - implementation in `Bridge/ReplayEvents.ts`.
	//
	// Only a complete bridge replays. A channel that failed to register or an
	// installer that threw leaves the consumer set partial, and replaying into
	// it delivers buffered events to listeners that were never installed while
	// reporting a successful boot. Failed wiring is retried on a bounded timer
	// so a transient listen()/service failure recovers and then replays.
	const CompleteBridge = async (): Promise<void> => {
		if (Replayed) return;

		if (FailedChannels.length > 0 || FailedInstallers.length > 0) return;

		Replayed = true;

		await (await import("../ReplayEvents.js")).default(invoke);
	};

	const IncompleteSummary = (): string =>
		`channels: ${FailedChannels.join(", ") || "none"}; installers: ${FailedInstallers.join(", ") || "none"}`;

	const RetryFailedWiring = async (): Promise<void> => {
		for (const Channel of [...FailedChannels]) {
			const Attach = ChannelRetries.get(Channel);

			if (!Attach) continue;

			try {
				await Attach();
			} catch {
				/* still failing: remains recorded for the next attempt */
			}
		}

		for (const Name of [...FailedInstallers]) {
			const Run = InstallerRuns.get(Name);

			if (!Run) continue;

			await AttemptInstaller(Name, Run);
		}

		if (FailedChannels.length === 0 && FailedInstallers.length === 0) {
			await CompleteBridge();

			return;
		}

		ScheduleWiringRetry();
	};

	const ScheduleWiringRetry = (): void => {
		if (WiringRetryTimer !== undefined) return;

		if (FailedChannels.length === 0 && FailedInstallers.length === 0) {
			return;
		}

		if (WiringRetriesLeft <= 0) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeReplayEventsFailed,

				`replay skipped: incomplete bridge after ${MAX_WIRING_RETRIES} wiring retries (${IncompleteSummary()})`,

				{
					Source: "Function/InstallSkyBridge.ts:2298",
					Tag: "sky-bridge",
				},
			);

			return;
		}

		WiringRetriesLeft -= 1;

		WiringRetryTimer = ScheduleTimeout(
			SystemClock,

			() => {
				WiringRetryTimer = undefined;

				void RetryFailedWiring().catch((RetryError) => {
					RecordDiagnostic(
						DiagnosticEvent.BridgeServiceCallFailed,

						`wiring retry failed: ${RetryError instanceof Error ? RetryError.message : String(RetryError)}`,

						{
							Source: "Function/InstallSkyBridge.ts:2315",
							Tag: "sky-bridge",
						},
					);
				});
			},

			WIRING_RETRY_DELAY_MS,
		);
	};

	Cleanups.push(() => {
		if (WiringRetryTimer !== undefined) {
			WiringRetryTimer.Cancel();

			WiringRetryTimer = undefined;
		}
	});

	if (FailedChannels.length > 0 || FailedInstallers.length > 0) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeReplayEventsFailed,

			`replay deferred: incomplete bridge (${IncompleteSummary()}); retrying up to ${MAX_WIRING_RETRIES} times`,

			{
				Source: "Function/InstallSkyBridge.ts:2335",
				Tag: "sky-bridge",
			},
		);

		ScheduleWiringRetry();
	} else {
		await CompleteBridge();
	}
}
