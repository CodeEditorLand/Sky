import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import ToMountain from "./Diagnostic.js";

import { ApplyTreeViewUIState } from "./InstallTreeView.js";

import { Relay, SimpleRelay } from "./Relay.js";

/**
 * # Sky/Source/Function/Sky/Bridge/InstallDeadChannelListeners.ts: install Sky listeners for Mountain channels that had no handler
 *
 * @module Sky/Bridge/InstallDeadChannelListeners
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: registers a handler for every Mountain → Sky channel owned by this module (tree-view create/UI state, configuration, extension lifecycle, security, statusbar, terminal pid, debug start/register, workspace trust, window maximize and the extra DOM relays).
 * - `MUST` re-dispatch every payload as a DOM `CustomEvent` on its `cel:<channel>` name.
 * - Workspace trust changes store the boolean in `globalThis.__CEL_WORKSPACE_TRUSTED__`, mirror it on `<html data-workspace-trusted>`, and call `WorkspaceTrust.setWorkspaceTrust(trusted)` (or `setTrust`) when the workbench exposes that service; window maximize changes store `globalThis.__CEL_WINDOW_MAXIMIZED__` and mirror it on `<html data-window-maximized>`.
 * - Configuration changes call `IConfigurationService.reloadConfiguration`; extension install/uninstall executes `workbench.extensions.action.refreshExtension`; security incidents call `INotificationService.error`/`warn`/`info`; statusbar create calls `SetOrUpdateEntry`; terminal pids are stored in `globalThis.__CEL_TERMINAL_PIDS__`.
 * - `MUST` defer a service-backed call made before `__CEL_SERVICES__` is populated and retry it once on `cel:services-ready` (keeping the latest payload per channel), while still dispatching the DOM event immediately.
 * - Tree-view UI-state channels (`set-badge`, `set-message`, `set-title`, `restore-state`, `node-expanded`, `selection-changed`) are applied to the live workbench tree view through `ApplyTreeViewUIState` before their `cel:tree-view:*` DOM relay.
 * - `MUST NOT` throw from a listener: service calls are wrapped in `try`/`catch` and swallowed.
 *
 * ## Limits
 *
 * - Does not mint a debug adapter descriptor factory; debug start/register are DOM relays only.
 * - Service-dependent events (configuration, extension install/uninstall, security and workspace trust) queue their latest service call and retry once on the next `cel:services-ready`; a service that never becomes ready leaves the queued call pending, and no other handler in this module retries.
 */
// `GetServices` returns a heterogenous bag whose actual interface
// (`CelServices`) is private to Bridge.ts. Use a structural probe
// for the two surfaces we actually touch (Configuration + Notification)
// so we stay decoupled from Bridge.ts's internal type without
// re-importing it.
declare global {

	var __CEL_TERMINAL_PIDS__: Map<string, number> | undefined;
}

/** Structural view of the workbench services this bridge probes. */
interface ServicesProbe {

	Configuration?: { reloadConfiguration?: () => unknown };

	Notification?: {
		error?: (m: string) => unknown;

		warn?: (m: string) => unknown;

		info?: (m: string) => unknown;
	};

	Commands?: {
		executeCommand?: (CommandID: string, ...Args: unknown[]) => unknown;
	};
}

/**
 * Register the dead-channel listeners and relay their payloads to the DOM.
 */
export default async (Dependencies: {
	Register: (
		Channel: string,

		Handler: (Payload: unknown) => void,
	) => Promise<void>;

	GetServices: () => ServicesProbe | null;

	SetOrUpdateEntry: (Payload: unknown) => void;
}): Promise<void> => {

	const { Register, GetServices, SetOrUpdateEntry } = Dependencies;

	/** Latest deferred service call per channel, flushed on services-ready. */
	const Deferred = new Map<string, () => boolean>();

	let DeferredArmed = false;

	/** Run one service-backed call now, or queue it for `cel:services-ready`. */
	const WhenService = (Key: string, Run: () => boolean): void => {
		try {
			if (Run()) {
				Deferred.delete(Key);

				return;
			}
		} catch {
			/* fall through to the deferred retry */
		}

		Deferred.set(Key, Run);

		if (DeferredArmed) return;

		DeferredArmed = true;

		try {
			if (typeof window !== "undefined") {
				window.addEventListener(
					"cel:services-ready",

					(): void => {
						DeferredArmed = false;

						const Pending = [...Deferred.values()];

						Deferred.clear();

						for (const Each of Pending) {
							try {
								Each();
							} catch {
								/* one retry must not block the rest */
							}
						}
					},

					{
						once: true,
					},
				);
			}
		} catch {
			/* no window: the deferred call cannot be retried */

			DeferredArmed = false;
		}
	};

	// Tree-view create. The DOM handler in `Bridge.ts` reads
	// `Detail.viewId` and binds a `dataProvider` against the
	// workbench's `TreeViewByViewId` map - dispatching the event is
	// the only signal it needs.
	await Register(
		SkyEvent.TreeViewCreate,

		SimpleRelay("cel:tree-view:create"),
	);

	// Configuration mutated. Force the workbench to reload its
	// per-target cache so downstream `onDidChangeConfiguration`
	// listeners (editor, themes, extensions) see the new values
	// without waiting for the next workbench tick.
	await Register(SkyEvent.ConfigurationChanged, (Payload: unknown) => {
		WhenService("configuration", () => {
			try {
				const Config = GetServices()?.Configuration;

				const Reload = Config?.reloadConfiguration;

				if (typeof Reload !== "function") return false;

				const Result = Reload.call(Config) as
					{ catch?: (Handler: () => void) => unknown } | undefined;

				if (Result && typeof Result.catch === "function") {
					Result.catch(() => {});
				}

				return true;
			} catch {
				return false;
			}
		});

		Relay("cel:configuration:changed", Payload);
	});

	// Extension lifecycle: install / uninstall.
	//
	// Mountain emits these after `extensions:install` (VsixInstaller)
	// succeeds and after a successful `extensions:uninstall`. Stock
	// VS Code's Extensions view does not subscribe to a public hook
	// firing from outside its own `IExtensionGalleryService` install
	// pipeline, so the view stays stale unless we poke it.
	//
	// The workbench command `workbench.extensions.action.refreshExtension`
	// is the same action the "Refresh" toolbar button triggers - it
	// calls `IExtensionsWorkbenchService.queryLocal()` internally,
	// which re-reads `IExtensionManagementService.getInstalled()` and
	// rebuilds the view model. Executing it on every install/uninstall
	// makes the sidebar refresh live without a workbench reload.
	//
	// The `CustomEvent` dispatch is kept so any Wind orchestration
	// layer or React component can also listen at the DOM level.
	const RefreshExtensionsView = (Services: ServicesProbe | null): boolean => {
		try {
			const Execute = Services?.Commands?.executeCommand;

			if (typeof Execute !== "function") return false;

			const Result = Execute.call(
				Services!.Commands,

				"workbench.extensions.action.refreshExtension",
			) as unknown;

			if (
				Result &&
				typeof (Result as { catch?: unknown }).catch === "function"
			) {
				(Result as { catch: (handler: () => void) => unknown }).catch(
					() => {},
				);
			}

			return true;
		} catch {
			/* swallow - the CustomEvent dispatch below still fires */

			return false;
		}
	};

	await Register(SkyEvent.ExtensionsInstalled, (Payload: unknown) => {
		WhenService("extensions-installed", () =>
			RefreshExtensionsView(GetServices()),
		);

		Relay("cel:extensions:installed", Payload);
	});

	await Register(SkyEvent.ExtensionsUninstalled, (Payload: unknown) => {
		WhenService("extensions-uninstalled", () =>
			RefreshExtensionsView(GetServices()),
		);

		Relay("cel:extensions:uninstalled", Payload);
	});

	// Security incident. Surface high-severity events via the
	// workbench `INotificationService` so they pop the toaster
	// instead of dying silently in a DOM-only relay no UI listens
	// to. Severity follows VS Code's MessageSeverity enum
	// (1=Info, 2=Warning, 3=Error).
	await Register(SkyEvent.SecurityIncident, (Payload: unknown) => {
		WhenService("security", () => {
			try {
				const Notification = GetServices()?.Notification;

				if (!Notification) return false;

				const Fields = Payload as Record<string, unknown> | undefined;

				const Type = String(Fields?.["type"] ?? "security");

				const Extension = Fields?.["ext"] ?? Fields?.["extensionId"];

				const Message = Extension
					? `[${Type}] ${Extension}: ${Fields?.["message"] ?? ""}`
					: `[${Type}] ${Fields?.["message"] ?? ""}`;

				const Severity = Number(Fields?.["severity"] ?? 2);

				if (Severity >= 3 && typeof Notification.error === "function") {
					Notification.error(Message);
				} else if (
					Severity >= 2 &&
					typeof Notification.warn === "function"
				) {
					Notification.warn(Message);
				} else if (typeof Notification.info === "function") {
					Notification.info(Message);
				} else {
					return false;
				}

				return true;
			} catch {
				return false;
			}
		});

		Relay("cel:security:incident", Payload);
	});

	// Statusbar create. Forwards through the install-time
	// `SetOrUpdateEntry` helper so creation calls
	// `IStatusbarService.addEntry(...)` and stashes the accessor in
	// the shared `StatusbarAccessors` map - identical to the path
	// `sky://statusbar/set-entry` already takes.
	await Register(SkyEvent.StatusBarCreate, (Payload: unknown) => {
		try {
			SetOrUpdateEntry(Payload);
		} catch (Error) {
			ToMountain(
				"sky-bridge",

				"[SkyBridge] statusbar/create failed",

				Error,
			);
		}

		Relay("cel:statusbar:create", Payload);
	});

	// Terminal pid. Stash the pid in `globalThis.__CEL_TERMINAL_PIDS__`
	// so synchronous lookups don't have to wait for an async DOM
	// event round-trip.
	await Register(SkyEvent.TerminalProcessId, (Payload: unknown) => {
		try {
			const Map_ =
				globalThis.__CEL_TERMINAL_PIDS__ ??
				(globalThis.__CEL_TERMINAL_PIDS__ = new Map<string, number>());

			const Fields = Payload as Record<string, unknown> | undefined;

			const ID = String(Fields?.["id"] ?? "");

			const PID = Number(Fields?.["pid"] ?? 0);

			if (ID && PID > 0) Map_.set(ID, PID);
		} catch {
			/* swallow */
		}

		Relay("cel:terminal:processId", Payload);
	});

	// Tree-view UI state. Mountain emits these when the extension host
	// changes a tree view's badge/message/title, restores persisted state,
	// or reports expansion/selection. Apply them to the live workbench
	// tree view (the workbench-side `MainThreadTreeViews` behaviour) and
	// fan out a DOM event for Sky-side mirrors.
	const TreeViewStateChannels: ReadonlyArray<readonly [string, string]> = [
		[SkyEvent.TreeViewSetBadge, "cel:tree-view:set-badge"],

		[SkyEvent.TreeViewSetMessage, "cel:tree-view:set-message"],

		[SkyEvent.TreeViewSetTitle, "cel:tree-view:set-title"],

		[SkyEvent.TreeViewRestoreState, "cel:tree-view:restore-state"],

		[SkyEvent.TreeViewNodeExpanded, "cel:tree-view:node-expanded"],

		[SkyEvent.TreeViewSelectionChanged, "cel:tree-view:selection-changed"],
	];

	for (const [Channel, EventName] of TreeViewStateChannels) {
		await Register(Channel, (Payload: unknown) => {
			try {
				ApplyTreeViewUIState(
					GetServices as unknown as () => any,

					Channel,

					Payload,
				);
			} catch {
				/* swallow - tree view may not be mounted yet */
			}

			Relay(EventName, Payload);
		});
	}

	// Debug session start + adapter register. DOM relays only -
	// `IDebugService.adapterManager.registerDebugAdapterDescriptorFactory`
	// is the workbench API but registering an adapter from Sky
	// requires a real factory descriptor we don't currently mint.
	await Register(
		SkyEvent.DebugStart,

		SimpleRelay("cel:debug:start"),
	);

	await Register(
		SkyEvent.DebugRegister,

		SimpleRelay("cel:debug:register"),
	);

	// Workspace trust: Mountain's `WorkspaceProvider.RequestWorkSpaceTrust`
	// emits `{ trusted }` after persisting the decision. Keep the shell-side
	// state in sync so Sky components can read it synchronously and mirror it
	// onto the root element; when the workbench exposes a trust service, push
	// the decision into it as well.
	await Register(SkyEvent.WorkspaceTrustChanged, (Payload: unknown) => {
		try {
			const Fields = Payload as Record<string, unknown> | undefined;

			const Trusted = Payload === true || Fields?.["trusted"] === true;

			(
				globalThis as unknown as {
					__CEL_WORKSPACE_TRUSTED__?: boolean;
				}
			).__CEL_WORKSPACE_TRUSTED__ = Trusted;

			try {
				document.documentElement?.setAttribute(
					"data-workspace-trusted",

					Trusted ? "true" : "false",
				);
			} catch {
				/* document may be unavailable in a headless install */
			}

			try {
				WhenService("workspace-trust", () => {
					try {
						const Trust = (
							GetServices() as unknown as {
								WorkspaceTrust?: {
									setWorkspaceTrust?: (
										Trusted: boolean,
									) => unknown;

									setTrust?: (Trusted: boolean) => unknown;
								};
							}
						)?.WorkspaceTrust;

						if (typeof Trust?.setWorkspaceTrust === "function") {
							Trust.setWorkspaceTrust(Trusted);

							return true;
						}

						if (typeof Trust?.setTrust === "function") {
							Trust.setTrust(Trusted);

							return true;
						}

						return false;
					} catch {
						return false;
					}
				});
			} catch {
				/* trust service may not be exposed yet */
			}
		} catch {
			/* swallow - never throw from a trust listener */
		}

		Relay("cel:workspace:trustChanged", Payload);
	});

	// Window maximize state: Mountain emits the boolean (or `{ maximized }`)
	// after nativeHost maximize/unmaximize; keep a synchronous shell mirror and
	// the root-element attribute for CSS layout.
	await Register(SkyEvent.WindowMaximizeChanged, (Payload: unknown) => {
		try {
			const Fields = Payload as Record<string, unknown> | undefined;

			const Maximized =
				Payload === true || Fields?.["maximized"] === true;

			(
				globalThis as unknown as {
					__CEL_WINDOW_MAXIMIZED__?: boolean;
				}
			).__CEL_WINDOW_MAXIMIZED__ = Maximized;

			try {
				document.documentElement?.setAttribute(
					"data-window-maximized",

					Maximized ? "true" : "false",
				);
			} catch {
				/* document may be unavailable in a headless install */
			}
		} catch {
			/* swallow */
		}

		Relay("cel:window:maximize-changed", Payload);
	});

	// Remaining Mountain-emitted channels that had no Sky listener (the
	// generated `SkyChannels.ts` listed them as emitted-but-unlistened).
	// Each fans out as a DOM CustomEvent so any shell component or Wind
	// layer can subscribe; no workbench service call is required.
	const ExtraRelays: ReadonlyArray<readonly [string, string]> = [
		[SkyEvent.CommandsExecuted, "cel:commands:executed"],

		[SkyEvent.DebugBreakpointsChanged, "cel:debug:breakpoints-changed"],

		[SkyEvent.DebugStopped, "cel:debug:stopped"],

		[SkyEvent.EditorActiveChanged, "cel:editor:active-changed"],

		[SkyEvent.LanguageServerStatus, "cel:language:server-status"],

		[SkyEvent.StorageChanged, "cel:storage:changed"],

		[SkyEvent.SCMGroupChanged, "cel:scm:group-changed"],

		[SkyEvent.TaskCompleted, "cel:task:completed"],

		[SkyEvent.TestPayload, "cel:test:payload"],

		[
			SkyEvent.WebviewConfigurationUpdate,

			"cel:webview:configuration-update",
		],

		[SkyEvent.WebviewKeybindingsUpdate, "cel:webview:keybindings-update"],

		[SkyEvent.WebviewReady, "cel:webview:ready"],

		[SkyEvent.WebviewThemeUpdate, "cel:webview:theme-update"],

		[SkyEvent.WorkspaceEnter, "cel:workspace:enter"],

		// Mountain-emitted channels without a dedicated workbench service
		// handler. This generic DOM relay is their Sky listener, so generated
		// SkyChannels.ts reports ListenedFromSky=true for them; relay them so
		// Wind/Sky consumers can observe the event instead of dropping it.
		[SkyEvent.DebugStop, "cel:debug:stop"],

		[SkyEvent.DocumentsRenamed, "cel:documents:renamed"],

		// `sky://terminal/property-changed` is owned by
		// `InstallProgressTerminalWorkSpace` (it resolves pending cwd requests
		// and renames the custom-PTY instance before relaying
		// `cel:terminal:property-changed`), so it is not listed here.

		[SkyEvent.VFSFileChange, "cel:vfs:fileChange"],

		[SkyEvent.WebviewCreated, "cel:webview:created"],

		[SkyEvent.WebviewDisposed, "cel:webview:disposed"],

		[SkyEvent.WebviewFindInFrame, "cel:webview:findInFrame"],

		[SkyEvent.WebviewOptionsChanged, "cel:webview:options-changed"],

		[SkyEvent.WebviewRevealed, "cel:webview:revealed"],

		[SkyEvent.WebviewStopFindInFrame, "cel:webview:stopFindInFrame"],
	];

	for (const [Channel, EventName] of ExtraRelays) {
		await Register(Channel, SimpleRelay(EventName));
	}
};
