import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { ToMountain } from "./Diagnostic.js";

import { Relay, SimpleRelay } from "./Relay.js";

/**
 * # Sky/Source/Function/Sky/Bridge/InstallDeadChannelListeners.ts: install Sky listeners for Mountain channels that had no handler
 *
 * @module Sky/Bridge/InstallDeadChannelListeners
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: registers a handler for every Mountain → Sky channel owned by this module (tree-view create, configuration, extension lifecycle, security, statusbar, terminal pid, debug start/register and the extra DOM relays).
 * - `MUST` re-dispatch every payload as a DOM `CustomEvent` on its `cel:<channel>` name.
 * - Configuration changes call `IConfigurationService.reloadConfiguration`; extension install/uninstall executes `workbench.extensions.action.refreshExtension`; security incidents call `INotificationService.error`/`warn`/`info`; statusbar create calls `SetOrUpdateEntry`; terminal pids are stored in `globalThis.__CEL_TERMINAL_PIDS__`.
 * - `MUST NOT` throw from a listener: service calls are wrapped in `try`/`catch` and swallowed.
 *
 * ## Limits
 *
 * - Does not mint a debug adapter descriptor factory; debug start/register are DOM relays only.
 * - Does not wait for workbench services; a call made before a service exists is dropped.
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
		executeCommand?: (CommandId: string, ...Args: unknown[]) => unknown;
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
		try {
			const Config = GetServices()?.Configuration;

			const Reload = Config?.reloadConfiguration;

			if (typeof Reload === "function") {
				const Result = Reload.call(Config) as
					{ catch?: (Handler: () => void) => unknown } | undefined;

				if (Result && typeof Result.catch === "function") {
					Result.catch(() => {});
				}
			}
		} catch {
			/* swallow - workbench may not have Configuration yet */
		}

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
	const RefreshExtensionsView = (Services: ServicesProbe | null): void => {
		try {
			const Execute = Services?.Commands?.executeCommand;

			if (typeof Execute === "function") {
				const Result = Execute.call(
					Services!.Commands,

					"workbench.extensions.action.refreshExtension",
				) as unknown;

				if (
					Result &&
					typeof (Result as { catch?: unknown }).catch === "function"
				) {
					(
						Result as { catch: (handler: () => void) => unknown }
					).catch(() => {});
				}
			}
		} catch {
			/* swallow - the CustomEvent dispatch below still fires */
		}
	};

	await Register(SkyEvent.ExtensionsInstalled, (Payload: unknown) => {
		RefreshExtensionsView(GetServices());

		Relay("cel:extensions:installed", Payload);
	});

	await Register(SkyEvent.ExtensionsUninstalled, (Payload: unknown) => {
		RefreshExtensionsView(GetServices());

		Relay("cel:extensions:uninstalled", Payload);
	});

	// Security incident. Surface high-severity events via the
	// workbench `INotificationService` so they pop the toaster
	// instead of dying silently in a DOM-only relay no UI listens
	// to. Severity follows VS Code's MessageSeverity enum
	// (1=Info, 2=Warning, 3=Error).
	await Register(SkyEvent.SecurityIncident, (Payload: unknown) => {
		try {
			const Services = GetServices();

			const Notification = Services?.Notification;

			if (Notification) {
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
				}
			}
		} catch {
			/* swallow - never throw from a security listener */
		}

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

		[SkyEvent.TaskCompleted, "cel:task:completed"],

		[SkyEvent.TestPayload, "cel:test:payload"],

		[
			SkyEvent.WebviewConfigurationUpdate,

			"cel:webview:configuration-update",
		],

		[SkyEvent.WebviewKeybindingsUpdate, "cel:webview:keybindings-update"],

		[SkyEvent.WebviewReady, "cel:webview:ready"],

		[SkyEvent.WebviewThemeUpdate, "cel:webview:theme-update"],

		[SkyEvent.WindowMaximizeChanged, "cel:window:maximize-changed"],

		[SkyEvent.WorkspaceEnter, "cel:workspace:enter"],
	];

	for (const [Channel, EventName] of ExtraRelays) {
		await Register(Channel, SimpleRelay(EventName));
	}
};
