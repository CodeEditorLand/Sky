/**
 * # Element/Sky/Source/Function/Sky/Bridge.ts: installs the `sky://` event bridge from Mountain to the VS Code workbench.
 *
 * @module Function/SkyBridge
 *
 * ## Contract
 *
 * - `InstallSkyBridge() -> Promise<void>`: installs every `sky://*` listener once and resolves when the install (including the replay drain) finishes; concurrent calls share one in-flight promise.
 * - MUST skip installation and resolve when `Disable` is `"true"`, `true` or `"1"` in `import.meta.env`, or `"1"`/`"true"` in `localStorage`.
 * - MUST register each channel through `Register`, which wraps the handler in a try/catch, reports a thrown handler with `ToMountain`, and records the channel in `FailedChannels` when `listen()` rejects.
 * - MUST keep exactly one listener per `sky://` channel: a channel already registered in this install pass is reported through `ToMountain` and skipped (the first owner wins; `Bridge.ts` registers its own tree-view/native channels before the sub-installers run).
 * - MUST preserve the `cel:*` DOM mirror of channels removed from `InstallFanOut`: `Register` relays `DiagnosticsChanged`, `EditorApplyEdits`/`EditorOpenDocument`/`EditorSaveAll`, `OutputReplace` and `StatusBarDispose`/`StatusBarDisposeEntry`/`StatusBarSetEntry` after the dedicated handler runs; the direct tree-view/native handlers relay `cel:tree-view:reveal`, `cel:tree-view:refresh` and `cel:native:openExternal`.
 * - MUST run each sub-installer through `RunInstaller` so one failure is logged and recorded without stopping the rest.
 * - MUST skip the replay drain when any channel or installer failed.
 * - Routes `sky://tree-view/reveal` to `Views.openView` and relays `cel:tree-view:reveal` for the item reveal, `sky://tree-view/refresh` to `TreeViewByViewId(...).refresh()`, and `sky://native/openExternal` to `window.open(url, "_blank", "noopener,noreferrer")`.
 * - Attaches the tree-view options and `ITreeView.dragAndDropController` from the `cel:tree-view:create` payload (`showCollapseAll`, `canSelectMany`, `manuallyManageCheckboxes`, `dragMimeTypes`, `dropMimeTypes`, `hasHandleDrag`, `hasHandleDrop`) and clears the controller on `cel:tree-view:dispose`; drag/drop calls travel through `cocoon:request` methods `tree.handleDrag`/`tree.handleDrop` and the `cocoon:notify` method `tree.releaseDragOperation`.
 * - Retains every `asFile()` entry of a `tree.handleDrop` transfer under its `requestId` and `fileData.id` until the drop request settles, and answers `sky://tree-view/resolveDropFileData` UI requests with `{ buffer: base64 }` (or `null` when the request, view or file is unknown) through `ResolveUIRequest`.
 * - `GetServices()` exposes the workbench service bag under canonical aliases (`ViewsService`, `QuickInputService`, `ProgressService`, `EditorService`, `CommandService`, `SCMService`, `Tests`, `DecorationsService`, `OutputService`) without overwriting an exposed key, and `GetOrCreateChannel` registers the descriptor with `IOutputChannelRegistry` when that service is exposed before creating the live channel.
 * - Also installs the wildcard Monaco language-feature providers through `Bridge/InstallLanguageFeatures.ts` (and inline completions through `Bridge/InstallInlineCompletions.ts`); both are non-fatal and forward to Mountain's `language:*` IPC bridge.
 * - Installs the comment-state mirror and viewlet bridge through `Bridge/InstallComments.ts`: `sky://comments/threads-changed` updates an in-memory controller/thread mirror, fans out `cel:comments:threads-changed`, and (when `__CEL_SERVICES__.Comment`/`CommentService` exposes `ICommentService`) registers bridge controllers and applies `updateComments` so the workbench Comments viewlet paints the mirrored threads. `revealThread` becomes the active/current thread; pre-install state is replayed by fetching Mountain's `sky:comments:snapshot` command on install and `cel:services-ready` (`CommentLoaded` -> `Synced`), and a local `__CEL_COMMENTS_SEED__`/`cel:comments:seed` seed remains supported.
 * - Installs the notebook lifecycle mirror through `Bridge/InstallNotebooks.ts`: `sky://notebook/opened`, `sky://notebook/closed` and `sky://notebook/cell-status-bar` fan out as `cel:notebook:*` DOM events, a `cel:notebook:close` DOM event forwards `{ uri }` to Mountain's `sky:notebook:closed` IPC command, and the installer binds opened notebooks to the workbench notebook services exposed on `__CEL_SERVICES__` and drives save/kernel-source-action/variable/renderer-message requests through Mountain's `sky:notebook:*` IPC commands. `sky://notebook/editor-properties-changed` and `sky://notebook/document-changed` are forwarded to Cocoon (`ExtHostNotebookEditors$acceptEditorPropertiesChanged`/`$acceptEditorViewColumns`, `ExtHostNotebookDocuments$acceptModelChanged`), and workbench `INotebookEditor` selection/visible-range listeners forward directly. The kernel channels `sky://notebook/kernel-registered`/`kernel-updated`/`kernel-removed`/`kernel-affinity` register and update workbench kernels through `INotebookKernelService` (`NotebookKernel`/`NotebookKernelService`), forward execute/cancel to `ExtHostNotebookKernels$executeCells`/`$cancelCells`, mirror selection through `$acceptNotebookAssociation`, and apply kind 8/9 output `rawEvents` to the workbench notebook model.
 * - Sets `window.__CEL_SKY_BRIDGE_CLEANUP__`, which unlistens every registered channel, and calls it on `unload`.
 * - `RendererBridge` (`TauriBridge` default, `GrpcBridge` for
 *   `Transport=VineGRPC|VineGRPCWeb`, `BrowserBridge` for a browser route
 *   without Tauri/gRPC) is selected at route time by `SelectRendererBridge`
 *   from Wind's `SelectTransport(WindRoute)`: the Tauri bridge wraps the host
 *   `invoke`/`listen` unchanged, the gRPC bridge maps `MountainIPCInvoke` to
 *   `RendererService.Call` (or the `OpenStream` session) and `Listen` to
 *   `RendererService.Watch`, and the browser bridge uses the
 *   `__LAND_BROWSER_HOST__` hook, a Tauri webview's event listener or DOM
 *   events. `Register` listens through `Renderer.Listen`.
 * - `LoadGrpcRendererClient` reads the renderer endpoint/token/shell injected by
 *   Mountain's `WindowBuild` (`window.__LAND_GRPC_ENDPOINT__`,
 *   `window.__LAND_GRPC_TOKEN__`, `window.__LAND_GRPC_SHELL__`), a host object
 *   (`__LAND_HOST__.GrpcEndpoint`/`GrpcToken`) or the process environment and
 *   passes them to `CreateGrpcChannelClient({ Endpoint, Token, Shell })`; the
 *   token is never read from the page URL.
 * - The selected host is installed once before workbench boot as
 *   `globalThis.__LAND_HOST__` (the bridge object) with
 *   `globalThis.__LAND_HOST_INVOKE__` set to its `Invoke` port: Rest's
 *   `__LAND_HOST_INVOKE__` boot/enablement programs resolve through that host
 *   on every route, so a Tauri route with `VineGRPC`/`VineGRPCWeb` sends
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

// Single source of truth for Mountain → Sky event URIs. Importing from
// the Wind package avoids maintaining a parallel string table here and
// catches drift against Mountain's Rust `SkyEvent` enum at type-check
// time (Wind's TS table is the TS mirror of Common/IPC/SkyEvent.rs).
import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import {
	SelectTransport,
	WindRoute,
	type Route,
} from "@codeeditorland/wind/Target/Configuration/Route.js";

import { invoke as TauriCoreInvoke } from "@tauri-apps/api/core";

import { listen as TauriEventListen } from "@tauri-apps/api/event";

import { TauriInvoke as TauriHostInvoke } from "../Polyfill/Tauri.js";

import { CorrelateInvoke } from "./Bridge/Correlation.js";

import { ToMountain } from "./Bridge/Diagnostic.js";

import { Relay } from "./Bridge/Relay.js";

// ============================================================================
// RendererBridge - Tauri invoke/listen vs RendererService gRPC
// ============================================================================

/** One renderer bridge/host: Tauri invoke/listen, `Vine.RendererService` or the browser host. */
export interface RendererBridge {
	/** `TauriBridge` (default), `GrpcBridge` (`Transport=VineGRPC|VineGRPCWeb`) or `BrowserBridge`. */
	readonly Kind: "TauriBridge" | "GrpcBridge" | "BrowserBridge";

	/** Invoke one Tauri-shaped command (`MountainIPCInvoke`, `ResolveUIRequest`, ...). */
	Invoke<T = unknown>(
		Command: string,

		Args?: Record<string, unknown>,
	): Promise<T>;

	/** Subscribe to one event channel; resolves to the unlisten function. */
	Listen<T = unknown>(
		Channel: string,

		Handler: (Event: { payload: T }) => void,
	): Promise<() => void>;

	/** Release bridge resources (the gRPC stream/client when present). */
	Close?(): void;

	/** gRPC endpoint the bridge was configured with (gRPC routes only). */
	readonly GrpcEndpoint?: string;

	/** Per-session gRPC auth token (gRPC routes only). */
	readonly GrpcToken?: string;

	/** gRPC shell selector (`Tauri`/`Browser`/`Node`). */
	readonly GrpcShell?: string;
}

/** Tauri invoke signature the bridge needs. */
export type RendererBridgeInvoke = <T = unknown>(
	Command: string,

	Args?: Record<string, unknown>,
) => Promise<T>;

/** Tauri listen signature the bridge needs. */
export type RendererBridgeListen = (
	Event: string,

	Handler: (Event: { payload: any }) => void,
) => Promise<() => void>;

/** Structural RendererService client used by `GrpcBridge` (Wind's `GrpcChannelClient`). */
export interface GrpcRendererClient {
	Call<T = unknown>(
		Method: string,

		Params?: unknown,

		Options?: Record<string, unknown>,
	): Promise<T>;

	Notify(Method: string, Params?: unknown): Promise<void>;

	OpenStream?(Handlers?: Record<string, unknown>): {
		Call<T = unknown>(
			Method: string,

			Params?: unknown,

			Options?: Record<string, unknown>,
		): Promise<T>;

		Notify(Method: string, Params?: unknown): Promise<void>;

		Dispose(): void;
	};

	Watch(
		Filter: string,

		Handler: (Event: {
			Method: string;

			Payload: unknown;

			ChannelId: number;
		}) => void,
	): { dispose(): void };

	dispose?(): void;
}

/**
 * Resolve a Tauri invoke through the one shared Tauri accessor
 * (`Polyfill/Tauri.ts`), or `undefined` outside Tauri.
 */
function ResolveTauriInvoke(): RendererBridgeInvoke | undefined {
	try {
		const Invoke = TauriHostInvoke();

		return Invoke ? (Invoke as RendererBridgeInvoke) : undefined;
	} catch {
		return undefined;
	}
}

/** Build the unchanged Tauri bridge over the host invoke/listen. */
export function CreateTauriBridge(
	Invoke: RendererBridgeInvoke = TauriCoreInvoke as unknown as RendererBridgeInvoke,

	Listen: RendererBridgeListen = TauriEventListen as unknown as RendererBridgeListen,
): RendererBridge {
	return {
		Invoke: <T>(Command: string, Args?: Record<string, unknown>) =>
			Invoke<T>(Command, Args),

		Kind: "TauriBridge",

		Listen: <T>(
			Channel: string,

			Handler: (Event: { payload: T }) => void,
		) => Listen(Channel, Handler),
	};
}

/**
 * Resolve the renderer gRPC endpoint/token/shell injected by Mountain's
 * `WindowBuild` initialization script (`window.__LAND_GRPC_*`), a host object,
 * or the process environment. The token never comes from the page URL.
 */
function ResolveGrpcClientOptions(): Record<string, unknown> | undefined {
	try {
		const Host = globalThis as {
			__LAND_GRPC_ENDPOINT__?: unknown;
			__LAND_GRPC_TOKEN__?: unknown;
			__LAND_GRPC_SHELL__?: unknown;
			__LAND_GRPC_CA__?: unknown;
			__LAND_HOST__?: {
				GrpcEndpoint?: unknown;
				GrpcToken?: unknown;
			};
			process?: { env?: Record<string, string | undefined> };
		};

		const Env = Host.process?.env ?? {};

		const Endpoint =
			typeof Host.__LAND_GRPC_ENDPOINT__ === "string"
				? Host.__LAND_GRPC_ENDPOINT__
				: typeof Host.__LAND_HOST__?.GrpcEndpoint === "string"
					? Host.__LAND_HOST__.GrpcEndpoint
					: Env["LAND_MOUNTAIN_GRPC"];

		const Token =
			typeof Host.__LAND_GRPC_TOKEN__ === "string"
				? Host.__LAND_GRPC_TOKEN__
				: typeof Host.__LAND_HOST__?.GrpcToken === "string"
					? Host.__LAND_HOST__.GrpcToken
					: Env["VINE_AUTH_TOKEN"];

		const CaPath =
			typeof Host.__LAND_GRPC_CA__ === "string"
				? Host.__LAND_GRPC_CA__
				: Env["LAND_MOUNTAIN_GRPC_CA"];

		const Shell =
			typeof Host.__LAND_GRPC_SHELL__ === "string"
				? Host.__LAND_GRPC_SHELL__
				: WindRoute.Shell;

		const Options: Record<string, unknown> = {};

		if (Endpoint) Options["Endpoint"] = Endpoint;

		if (Token) Options["Token"] = Token;

		if (CaPath) Options["CaPath"] = CaPath;

		if (Shell) Options["Shell"] = Shell;

		return Object.keys(Options).length > 0 ? Options : undefined;
	} catch {
		return undefined;
	}
}

/** Load Wind's RendererService client only when the gRPC bridge is actually selected. */
async function LoadGrpcRendererClient(): Promise<GrpcRendererClient> {
	const Module =
		(await import("@codeeditorland/wind/Target/Service/GrpcChannelClient.js")) as {
			CreateGrpcChannelClient: (
				Options?: Record<string, unknown>,
			) => GrpcRendererClient;
		};

	return Module.CreateGrpcChannelClient(ResolveGrpcClientOptions());
}

/**
 * Build the RendererService bridge: `MountainIPCInvoke` maps to
 * `RendererService.Call` (or the `OpenStream` session when the client exposes
 * one), `Listen` maps to `RendererService.Watch`, and Tauri-only commands fall
 * back to the Tauri host when present (VineGRPC on Tauri) or to `Call` with
 * the command name.
 */
export function CreateGrpcBridge(
	Client?: GrpcRendererClient | (() => Promise<GrpcRendererClient>),
): RendererBridge {
	let Resolved: GrpcRendererClient | undefined;

	let Pending: Promise<GrpcRendererClient> | undefined;

	let Stream:
		ReturnType<NonNullable<GrpcRendererClient["OpenStream"]>> | undefined;

	const GetClient = async (): Promise<GrpcRendererClient> => {
		if (Resolved) return Resolved;

		if (!Pending) {
			Pending =
				typeof Client === "function"
					? Client()
					: Promise.resolve(Client ?? LoadGrpcRendererClient());
		}

		Resolved = await Pending;

		return Resolved;
	};

	return {
		Close: () => {
			try {
				Stream?.Dispose();
			} catch {}

			Stream = undefined;

			try {
				Resolved?.dispose?.();
			} catch {}

			Resolved = undefined;

			Pending = undefined;
		},

		Invoke: async <T>(
			Command: string,

			Args?: Record<string, unknown>,
		): Promise<T> => {
			const ClientInstance = await GetClient();

			if (Command === "MountainIPCInvoke") {
				const Method = String(Args?.["method"] ?? "");

				const Params = Args?.["params"] ?? [];

				const CorrelationID =
					typeof Args?.["correlationId"] === "string" &&
					Args["correlationId"].length > 0
						? Args["correlationId"]
						: undefined;

				const Options =
					CorrelationID === undefined ? undefined : { CorrelationID };

				const Open = ClientInstance.OpenStream;

				if (Open) {
					Stream ??= Open.call(ClientInstance);

					return Stream.Call<T>(Method, Params, Options);
				}

				return ClientInstance.Call<T>(Method, Params, Options);
			}

			// Tauri-only commands (`ResolveUIRequest`, `RenderDevLog`,
			// `DispatchFrontendCommand`): keep the Tauri host when one exists
			// (VineGRPC on Tauri); a pure browser host maps the command name
			// onto a RendererService call instead of silently dropping it.
			const Tauri = ResolveTauriInvoke();

			if (Tauri) return Tauri<T>(Command, Args);

			return ClientInstance.Call<T>(Command, [Args ?? {}]);
		},

		Kind: "GrpcBridge",

		Listen: async <T>(
			Channel: string,

			Handler: (Event: { payload: T }) => void,
		) => {
			const ClientInstance = await GetClient();

			const Subscription = ClientInstance.Watch(
				Channel,

				(Event) => Handler({ payload: Event.Payload as T }),
			);

			return () => Subscription.dispose();
		},
	};
}

/** Resolve a browser-provided invoke/listen hook installed by a browser proxy. */
function ResolveBrowserHost(): {
	Invoke?: RendererBridgeInvoke;
	Listen?: RendererBridgeListen;
} | undefined {
	try {
		const Host = (globalThis as any).__LAND_BROWSER_HOST__;

		return Host && typeof Host === "object" ? Host : undefined;
	} catch {
		return undefined;
	}
}

/**
 * Build the browser host: a `__LAND_BROWSER_HOST__` hook when a browser proxy
 * installed one, otherwise DOM `land:event:<channel>` events and an explicit
 * invoke refusal (a Tauri invoke is used only when the page is a Tauri webview).
 */
export function CreateBrowserBridge(): RendererBridge {
	return {
		Invoke: async <T>(
			Command: string,

			Args?: Record<string, unknown>,
		): Promise<T> => {
			const Browser = ResolveBrowserHost();

			if (typeof Browser?.Invoke === "function") {
				return Browser.Invoke<T>(Command, Args);
			}

			const Tauri = ResolveTauriInvoke();

			if (Tauri) return Tauri<T>(Command, Args);

			throw new Error(
				`Land browser host has no invoke transport for ${Command}`,
			);
		},

		Kind: "BrowserBridge",

		Listen: async <T>(
			Channel: string,

			Handler: (Event: { payload: T }) => void,
		) => {
			const Browser = ResolveBrowserHost();

			if (typeof Browser?.Listen === "function") {
				return Browser.Listen(
					Channel,

					Handler as (Event: { payload: any }) => void,
				);
			}

			if (ResolveTauriInvoke()) {
				return TauriEventListen(
					Channel,

					Handler as (Event: { payload: any }) => void,
				);
			}

			if (
				typeof window !== "undefined" &&
				typeof window.addEventListener === "function"
			) {
				const EventName = `land:event:${Channel}`;

				const Listener = (Event: Event): void =>
					Handler({
						payload: (Event as CustomEvent).detail as T,
					});

				window.addEventListener(EventName, Listener);

				return () => window.removeEventListener(EventName, Listener);
			}

			return () => {};
		},
	};
}

/**
 * Select the renderer host from the resolved route: `GrpcChannelClient`
 * (Transport `VineGRPC`/`VineGRPCWeb`) selects `GrpcBridge`; Tauri transports
 * select `TauriBridge`; every other browser route gets `BrowserBridge`.
 */
export function SelectRendererBridge(
	SelectedRoute: Route = WindRoute,
): RendererBridge {
	const Selection = SelectTransport(SelectedRoute);

	if (Selection.MainProcessService === "GrpcChannelClient") {
		return CreateGrpcBridge();
	}

	if (
		Selection.Renderer === "TauriChannel" ||
		Selection.Renderer === "TauriEvents" ||
		Selection.MainProcessService === "TauriChannelClient" ||
		Selection.MainProcessService === "TauriMainProcessService"
	) {
		return CreateTauriBridge();
	}

	return CreateBrowserBridge();
}

/** The route-selected renderer host (Tauri default; gRPC on VineGRPC routes; browser otherwise). */
export const Renderer = SelectRendererBridge();

/** The global key the route-selected host is installed under before boot. */
export const Host_Global = "__LAND_HOST__";

/** The global key for the host's `Invoke` port (the Rest boot placeholder target). */
export const Host_Invoke_Global = "__LAND_HOST_INVOKE__";

/** Resolve the bridge-provided host installed on `globalThis`, or `undefined` before install. */
export function ResolveHost(): RendererBridge | undefined {
	try {
		const Host = (globalThis as any)[Host_Global];

		return Host && typeof Host.Invoke === "function"
			? (Host as RendererBridge)
			: undefined;
	} catch {
		return undefined;
	}
}

/**
 * Install `Bridge` (the route-selected `Renderer` by default) as the one host
 * seam before the workbench boots: `globalThis.__LAND_HOST__` is the host
 * object and `globalThis.__LAND_HOST_INVOKE__` is its `Invoke` port. The gRPC
 * endpoint/token/shell globals are copied onto the host when present.
 */
export function InstallHost(Bridge: RendererBridge = Renderer): RendererBridge {
	const Root = globalThis as any;

	const Host: RendererBridge = {
		...Bridge,

		...(Bridge.GrpcEndpoint === undefined &&
		typeof Root.__LAND_GRPC_ENDPOINT__ === "string"
			? { GrpcEndpoint: Root.__LAND_GRPC_ENDPOINT__ }
			: {}),

		...(Bridge.GrpcToken === undefined &&
		typeof Root.__LAND_GRPC_TOKEN__ === "string"
			? { GrpcToken: Root.__LAND_GRPC_TOKEN__ }
			: {}),

		...(Bridge.GrpcShell === undefined &&
		typeof Root.__LAND_GRPC_SHELL__ === "string"
			? { GrpcShell: Root.__LAND_GRPC_SHELL__ }
			: {}),
	};

	Root[Host_Global] = Host;

	Root[Host_Invoke_Global] = Host.Invoke;

	return Host;
}

// Install at module evaluation so a page that imports this module before the
// workbench entry (Manifest.astro, the Electron/Bundled layouts, Boot.ts) has
// the host seam in place before Rest's boot program runs.
InstallHost();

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
	if ((import.meta as { env?: { PROD?: boolean } }).env?.PROD === true)
		return;

	const Tracking = (await import("./Bridge/CelDispatchTracking.js")).default(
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
	TreeViewByViewId?: (viewId: string) => CelTreeView | null;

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
		Bag =
			(window as any).__CEL_SERVICES__ ??
			(globalThis as any).__CEL_SERVICES__ ??
			undefined;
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
const UriListMime = "text/uri-list";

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
		if (typeof btoa === "function") {
			let Binary = "";

			const ChunkSize = 0x8000;

			for (let Offset = 0; Offset < Bytes.length; Offset += ChunkSize) {
				const Chunk = Bytes.subarray(Offset, Offset + ChunkSize);

				Binary += String.fromCharCode.apply(
					null,

					Array.from(Chunk),
				);
			}

			return btoa(Binary);
		}
	} catch {
		/* fall through to the Node buffer */
	}

	try {
		const NodeBuffer = (globalThis as any).Buffer;

		if (NodeBuffer?.from) {
			return NodeBuffer.from(Bytes).toString("base64");
		}
	} catch {
		/* no encoder available */
	}

	return "";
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

			if (Type.toLowerCase() === UriListMime) {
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
	const DragMimeTypes = Array.isArray(Options.dragMimeTypes)
		? Options.dragMimeTypes.map(String)
		: [];

	const DropMimeTypes = Array.isArray(Options.dropMimeTypes)
		? Options.dropMimeTypes.map(String)
		: [];

	return {
		dragMimeTypes: DragMimeTypes,

		dropMimeTypes: DropMimeTypes,

		async handleDrag(Handles, OperationUuid) {
			try {
				const DTO = await invoke("MountainIPCInvoke", {
					method: "cocoon:request",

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
				method: "cocoon:notify",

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

			SourceTreeId,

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
					method: "cocoon:request",

					params: [
						"tree.handleDrop",

						{
							destinationViewId: ViewID,

							operationUuid: OperationUuid,

							requestId: RequestID,

							sourceTreeItemHandles: SourceTreeItemHandles,

							sourceViewId: SourceTreeId,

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
const InstallTreeViewDom = (): (() => void) => {
	if (typeof document === "undefined") return () => {};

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

				const TreeView = GetServices()?.TreeViewByViewId?.(ViewID);

				if (!TreeView) continue;

				try {
					if (typeof Options.showCollapseAll === "boolean") {
						TreeView.showCollapseAllAction =
							Options.showCollapseAll;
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

				const HasDrag =
					Options.hasHandleDrag === true ||
					Options.hasHandleDrop === true;

				const DragMimeTypes = Array.isArray(Options.dragMimeTypes)
					? Options.dragMimeTypes
					: [];

				const DropMimeTypes = Array.isArray(Options.dropMimeTypes)
					? Options.dropMimeTypes
					: [];

				if (
					HasDrag ||
					DragMimeTypes.length > 0 ||
					DropMimeTypes.length > 0
				) {
					try {
						TreeView.dragAndDropController =
							CreateTreeViewDragAndDropController(
								ViewID,

								Options,
							);
					} catch {
						/* controller setter may throw on a torn-down view */
					}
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

			const TreeView = GetServices()?.TreeViewByViewId?.(ViewID);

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
	(await import("./Bridge/ProbeServices.js")).default(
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
		const Meta = (import.meta as { env?: Record<string, unknown> }).env;

		if (Meta) {
			const Flag = Meta["Disable"];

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
export async function InstallSkyBridge(): Promise<void> {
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
	Cleanups.push(InstallTreeViewDom());

	// Drop-file bytes live only while their `tree.handleDrop` request runs;
	// clear any entry left by an interrupted drop when the bridge tears down.
	Cleanups.push(() => TreeViewDropFiles.clear());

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
			setTimeout(InstallDiagnosticsProbes, 0);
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
			(async () => (await import("./Bridge/Progress.js")).default())(),

			(async () =>
				(await import("./Bridge/Notification.js")).default(
					GetWorkbench,
				))(),

			(async () => (await import("./Bridge/BuildOpenArg.js")).default)(),

			(async () =>
				(await import("./Bridge/OutputChannels.js")).default(
					GetWorkbench,
				))(),

			(async () =>
				(await import("./Bridge/ApplyHTMLToWebView.js")).default)(),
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

		const Buffer = BaseGetOrCreateChannel(ID, Name);

		return Buffer;
	};

	// Channels and installers that failed to come up. The replay drain at the
	// end of this function must not run against an incomplete consumer set:
	// replaying into a partial bridge delivers events to listeners that were
	// never installed, and reports success while doing it.
	const FailedChannels: string[] = [];

	const FailedInstallers: string[] = [];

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
			ToMountain(
				"sky-bridge",

				`duplicate registration ignored for ${Channel} (one owner per channel)`,
			);

			return;
		}

		RegisteredChannels.add(Channel);

		// Centralized try/catch wrapper: a single bad handler must not
		// crash the Tauri listener loop, which would silently
		// disconnect future events on the same channel. Stock VS
		// Code's Emitter wraps each subscriber's call in a try/catch
		// for the same reason - one buggy listener should never
		// silence its peers.
		const MirrorEvent = DOMMirrorChannels[Channel];

		const SafeHandler = (Payload: any): void => {
			try {
				Handler(Payload);
			} catch (HandlerError) {
				ToMountain(
					"sky-bridge",

					`handler for ${Channel} threw: ${HandlerError instanceof Error ? HandlerError.message : String(HandlerError)}`,
				);
			}

			// The DOM mirror is independent of the workbench handler: a
			// throwing service call must not silence the `cel:*` event (and
			// vice versa). A mirror failure is swallowed.
			if (MirrorEvent) {
				try {
					Relay(MirrorEvent, Payload);
				} catch {
					/* DOM mirror is best-effort */
				}
			}
		};

		try {
			Cleanups.push(
				await Renderer.Listen<any>(Channel, (Event) =>
					SafeHandler(Event.payload),
				),
			);
		} catch (RegisterError) {
			// Tauri's `listen()` can reject if the IPC bridge is torn
			// down mid-install (e.g. window closing during boot). Log
			// and continue - the rest of the bridge install must
			// still complete so other channels work. The failure is
			// recorded so the replay gate can refuse an incomplete set.
			ToMountain(
				"sky-bridge",

				`failed to register listener for ${Channel}: ${RegisterError instanceof Error ? RegisterError.message : String(RegisterError)}`,
			);

			FailedChannels.push(Channel);

			RegisteredChannels.delete(Channel);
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
			ToMountain(
				"sky-bridge",

				`ResolveUIRequest failed reqId=${RequestIdentifier} err=${Error instanceof globalThis.Error ? Error.message : String(Error)}`,
			);
		});

	// Installer error isolation: every sub-installer thunk below runs
	// through this wrapper so one failed installer logs its name and the
	// rest of the batch still completes.
	const RunInstaller = async (
		Name: string,

		Run: () => Promise<unknown>,
	): Promise<void> => {
		try {
			await Run();
		} catch (InstallError) {
			ToMountain(
				"sky-bridge",

				`installer ${Name} failed: ${InstallError instanceof Error ? InstallError.message : String(InstallError)}`,
			);

			FailedInstallers.push(Name);
		}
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
	// We use `TreeViewByViewId` to look up the workbench's `ITreeView` and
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

			const TreeView = GetServices()?.TreeViewByViewId?.(ViewID);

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
			(await import("./Bridge/InstallEditorAndOutput.js")).default({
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
					await import("./Bridge/InstallStatusbar.js")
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
					await import("./Bridge/InstallDeadChannelListeners.js")
				).default({
					GetServices,
					Register,
					SetOrUpdateEntry,
				});
			},
		),

		// Commands bridge - implementation in `Bridge/InstallCommands.ts`.
		RunInstaller("InstallCommands", async () =>
			(await import("./Bridge/InstallCommands.js")).default({
				GetServices,
				Invoke: invoke,
				Register,
				ResolveUIRequest,
			}),
		),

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
			(await import("./Bridge/InstallWebView.js")).default({
				ApplyHTMLToWebView,
				Invoke: invoke,
				Register,
			}),
		),

		// Tasks, decorations, workspace edits and output-channel lifecycle.
		// Webview message/post-message/dispose relays live in InstallWebView.
		RunInstaller("InstallTasksAndDecorations", async () =>
			(await import("./Bridge/InstallTasksAndDecorations.js")).default({
				Register,
			}),
		),

		// ---- Search result provider (Land-native) ----
		// Implementation in `Bridge/InstallSearch.ts`. Routes Mountain's
		// `search:findFiles` / `search:findInFiles` IPC handlers into the
		// workbench's `ISearchService` so the Search viewlet shows results.
		RunInstaller("InstallSearch", async () =>
			(await import("./Bridge/InstallSearch.js")).default({
				GetServices,
				Invoke: invoke,
				Register,
			}),
		),

		// ---- SCM bridge (diagnostic only) ----
		// Mountain emits `sky://scm/{register,unregister,updateGroup}` when
		// extensions call `vscode.scm.createSourceControl(...)`, but the stock
		// VS Code workbench's `ISCMService` is populated by its own in-process
		// `MainThreadSCM.$registerSourceControl` path and never sees our
		// events. Until we route Cocoon's SCM traffic into the workbench's
		// service directly, subscribe here so the channels have a consumer
		// and the `sky-emit` DevLog tag stops reporting "0 listeners" drops -
		// the `cel:scm:*` CustomEvents fan out for any Sky-side component
		// that wants to mirror SCM state in its own UI.
		// Implementation in `Bridge/InstallSCM.ts`.
		RunInstaller("InstallSCM", async () =>
			(await import("./Bridge/InstallSCM.js")).default({ Register }),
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
			(await import("./Bridge/InstallTests.js")).default({
				Register,
			}),
		),

		// Progress + Terminal + Workspaces relays - implementation in
		// `Bridge/InstallProgressTerminalWorkSpace.ts`. Most of these are
		// thin DOM-event re-dispatchers keyed by Mountain's emit channel.
		RunInstaller("InstallProgressTerminalWorkSpace", async () =>
			(
				await import("./Bridge/InstallProgressTerminalWorkSpace.js")
			).default({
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
			(await import("./Bridge/InstallSimpleRelays.js")).default({
				Register,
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
			(await import("./Bridge/InstallFanOut.js")).default({
				Channels: [
					SkyEvent.ThemeChange,
					SkyEvent.TreeViewDispose,
					SkyEvent.TestRegistered,
					SkyEvent.SCMProviderAdded,
					SkyEvent.SCMProviderRemoved,
					SkyEvent.DocumentsOpen,
					SkyEvent.DocumentsSaved,
					SkyEvent.TerminalClosed,
					SkyEvent.TerminalOpened,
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
			(await import("./Bridge/InstallDiagnostics.js")).default({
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
			(await import("./Bridge/InstallBootMarks.js")).default({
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
				await import("./Bridge/InstallTreeView.js")
			).default({ GetServices, Invoke: invoke });
		}),

		// Debug + custom-editor channel relays - implementation in
		// `Bridge/InstallDebug.ts`. All nine channels are pure DOM-event
		// re-dispatchers; the workbench's own IDebugService /
		// ICustomEditorService handle the underlying flows through stock
		// VS Code internals.
		RunInstaller("InstallDebug", async () =>
			(await import("./Bridge/InstallDebug.js")).default({
				GetServices,
				Register,
			}),
		),

		// ---- Editor operations ----
		// Implementation in `Bridge/InstallEditorOperations.ts`. Covers
		// `sky://decoration/set-ranges`, `sky://editor/apply-text-edits`,
		// active-editor/selection push, and `sky://editor/revealRange`.
		RunInstaller("InstallEditorOperations", async () =>
			(await import("./Bridge/InstallEditorOperations.js")).default({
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
			(await import("./Bridge/InstallUIRequests.js")).default({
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
			(await import("./Bridge/InstallComments.js")).default({
				Register,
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
			(await import("./Bridge/InstallNotebooks.js")).default({
				Register,
			}),
		),
	]);

	// ---- Inline completions (Copilot / Roo ghost text) ----
	// Registers a Land InlineCompletionsProvider with Monaco's
	// ILanguageFeaturesService that forwards requests to Mountain, which
	// forwards to Cocoon's registered
	// `vscode.languages.registerInlineCompletionItemProvider` providers.
	// Non-fatal: a failure leaves ghost text unavailable and boot unaffected.
	void (async () => {
		try {
			await (
				await import("./Bridge/InstallInlineCompletions.js")
			).default({ GetServices, Invoke: invoke });
		} catch {
			/* non-fatal: inline ghost text won't work but boot is unaffected */
		}
	})();

	// ---- Language features (hover, completion, definition, ...) ----
	// Registers wildcard Monaco providers with the workbench's
	// ILanguageFeaturesService registries; each provider forwards to Mountain's
	// `language:provide*` IPC bridge, which dispatches to the Cocoon provider
	// registered through `vscode.languages.register*Provider`. Non-fatal: a
	// failure leaves language features unavailable and boot unaffected.
	void (async () => {
		try {
			await (
				await import("./Bridge/InstallLanguageFeatures.js")
			).default({ GetServices, Invoke: invoke });
		} catch {
			/* non-fatal: language features won't work but boot is unaffected */
		}
	})();

	// Cleanup helper (call on Tauri window close)
	(window as any).__CEL_SKY_BRIDGE_CLEANUP__ = () =>
		Cleanups.forEach((F) => F());

	window.addEventListener(
		"unload",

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
	// reporting a successful boot.
	if (FailedChannels.length > 0 || FailedInstallers.length > 0) {
		ToMountain(
			"sky-bridge",

			`replay skipped: incomplete bridge (channels: ${FailedChannels.join(", ") || "none"}; installers: ${FailedInstallers.join(", ") || "none"})`,
		);
	} else {
		await (await import("./Bridge/ReplayEvents.js")).default(invoke);
	}
}

/** Default export: the bridge installer. */
export default InstallSkyBridge;
