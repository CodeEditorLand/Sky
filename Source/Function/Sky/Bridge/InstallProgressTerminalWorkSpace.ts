/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace.ts: installs the progress, terminal and workspace channel handlers.
 *
 * ## Contract
 *
 * - Default export `(Dependencies) -> Promise<void>` taking `Register`, `GetWorkbench`, `ShowProgress`, `UpdateProgress`, `DismissProgress`; awaits `Register` for seventeen `SkyEvent` channels: `ProgressStart`, `ProgressBegin`, `ProgressUpdate`, `ProgressReport`, `ProgressComplete`, `ProgressEnd`, `NotificationProgressBegin`, `NotificationProgressUpdate`, `NotificationProgressEnd`, `TerminalShow`, `TerminalHide`, `TerminalResize`, `TerminalCreate`, `TerminalData`, `TerminalExit`, `TerminalPropertyChanged` and `WorkSpacesChanged`.
 * - Progress: payload ids are read from `id` or fall back to `handle` (Mountain's `ShowProgress`/`ReportProgress` and Vine's relayed `progress.complete` send `handle`, while `SkyEmit` sends `id`). `ProgressStart` and `ProgressBegin` share one handler, `ProgressUpdate` and `ProgressReport` share one handler, and `ProgressComplete`, `ProgressEnd` and `NotificationProgressEnd` share one handler; `NotificationProgressBegin` and `NotificationProgressUpdate` route into the same start/update handlers, so Mountain's `sky://notification/progress-*` channels drive the workbench progress instead of only a DOM relay. A start with `cancellable === true` goes through `__CEL_SERVICES__.Progress.withProgress({ location: 15, cancellable: true, title })` when available, whose cancel callback sends `cocoon:notify` `progress.cancel` with `{ handle: ID }`; otherwise `ShowProgress` is called. Updates report through the tracked `Report` or fall back to `UpdateProgress`; complete/end resolve the tracked entry or fall back to `DismissProgress`.
 * - Terminal: `TerminalShow` and `TerminalHide` execute `workbench.action.terminal.focus` and `workbench.action.closePanel`; `TerminalResize`, `TerminalCreate`, `TerminalData` and `TerminalExit` relay `cel:terminal:resize` (`{ cols, id, rows }`), `cel:terminal:create` (`{ extHostTerminalId, id, isExtensionTerminal, name, pid }`), `cel:terminal:data` (`{ data, id }`) and `cel:terminal:exit` (`{ id }`). Extension terminal ids announced on `TerminalCreate` are remembered so the instance listeners below can forward extension-PTY state.
 * - Ownership: under native RPC (`SkyTerminalAdapter.NativeExtensionHostOwns()`) the stock renderer's `MainThreadTerminalService` owns terminal creation, lifecycle, provider registration and instance notifications; Sky keeps only the DOM relays and yields those paths. The non-native fallback below is the terminal UI consumer of `cel:terminal:create`: when `__CEL_SERVICES__.Terminal.createTerminal` exists and the payload is an extension terminal (`isExtensionTerminal === true` or an `extHostTerminalId` string), it creates the workbench instance with `extHostTerminalId` (and `isExtensionCustomPtyTerminal: true` plus a `customPtyImplementation` for extension PTYs), so the extension-PTY path activates instead of spawning a local PTY; native extension terminals keep the `localPty` path (their `extHostTerminalId` lets Mountain reuse the already-spawned PTY). The host terminal id is mapped to the workbench instance id (by ext-host id or by the OS process id announced on `TerminalCreate`) for the event forwarding below; an existing instance carrying the same `extHostTerminalId` is reused instead of duplicated.
 * - When `__CEL_SERVICES__.Terminal` exposes instances/events, the bridge subscribes to `onAnyInstanceSelectionChange` (sends `cocoon:notify` `$acceptTerminalSelection` `{ id, selection }` for every terminal) and, per terminal instance, to `onDidInputData`, `onDimensionsChanged`, `onMaximumDimensionsChanged`, `onTitleChanged` and `onDidChangeShellType`. For extension terminals whose workbench instance uses a `customPtyImplementation`, input and resize are sent directly to Cocoon as `$acceptProcessInput` and `$acceptProcessResize`/`$acceptTerminalDimensions`; instances backed by `localPty` stay on Mountain's native/extension-forwarding path. Title and shell-type changes are forwarded only for extension instances.
 * - The `customPtyImplementation` child process drives the extension-PTY lifecycle: `start()` emits `onProcessReady` (`pid: 0`), `input(data)` sends `$acceptProcessInput` (every workbench write - typing, `sendText`, `runCommand`, the pre-launch queue - reaches the child process, so the instance `onDidInputData` listener skips bridge-created instances to avoid a double send), `shutdown(immediate)` sends `$acceptProcessShutdown` unless the instance is being disposed after exit, `getCwd()` / `getInitialCwd()` send `$acceptProcessRequestCwd` / `$acceptProcessRequestInitialCwd` and resolve from the `sky://terminal/property-changed` `cwd`/`initialCwd` property; `resize` stays a no-op because the instance `onDimensionsChanged` listener forwards `$acceptProcessResize`/`$acceptTerminalDimensions`; `acknowledgeDataEvent(charCount)` forwards `$acceptProcessAckDataEvent` for extension PTYs, and `$acceptProcessRequestLatency` has no workbench caller in the compiled workbench and is not sent.
 * - Terminal provider callbacks (non-native fallback only; stock `MainThreadTerminalService` registers link/completion/quick-fix/profile providers directly under native RPC): when `__CEL_SERVICES__` exposes `ITerminalLinkProviderService`/`ITerminalCompletionService`/`ITerminalQuickFixService`/`ITerminalProfileService` (Rest `CELExposeAccessor` publishes `TerminalLinkProvider`, `TerminalCompletion`, `TerminalQuickFix`, `TerminalProfile` and their `*Service` aliases), the bridge registers matching workbench providers and sends `cocoon:request` `$provideLinks`, `$provideTerminalCompletions`, `$provideTerminalQuickFixes` and `$createContributedProfileTerminal`, plus `cocoon:notify` `$activateLink`. The link provider is registered eagerly; completion/quick-fix/profile providers are refreshed from Mountain's `Terminal.GetProviders` snapshot at services-ready, terminal create, instance/active changes and `ITerminalProfileService.onDidChangeAvailableProfiles`; there is no polling timer (the coalesced catch-up after terminal create is a microtask). Each profile provider also creates a workbench contributed-profile entry through `ITerminalProfileService.registerInternalContributedProfile` (`{ extensionIdentifier, id, title }`, title defaulting to the provider id) and disposes it when the provider leaves the snapshot. `__CEL_TERMINAL_PROVIDER_STATE__` publishes `{ states, errors, refresh }`; each family tracks `ProviderRegistered -> Requested -> Reply -> Activated` (completion and quick-fix end at `Reply`). A missing service or a failed request records an explicit error in `errors` and logs `[Sky][terminal-provider] ...` instead of throwing.
 * - Default terminal profile provider (non-native fallback only): the snapshot's `defaultProfile` (`{ name, path, args, automationProfile }`, resolved by Mountain from `terminal.integrated.*` and platform defaults) registers a built-in `land.default` profile provider plus an internal contributed-profile entry titled with the resolved profile name. `createContributedTerminalProfile` calls Mountain's `Terminal.CreateContributedProfileTerminal` effect (`{ providerId: "land.default", options }`) through `DispatchFrontendCommand` - not Cocoon, because `land.default` has no extension-host provider - and Mountain spawns a native terminal from the resolved shell. `ITerminalProfileService.overrideDefaultProfile("", "land.default")` is called once so the workbench's programmatic default resolves to the same provider; an unchanged snapshot re-registers nothing and a failed service access records `profile:land.default` in `errors`. Under native RPC the workbench's own `ITerminalProfileResolverService` resolves the default profile (including contributed profiles) and stock `MainThreadTerminalService` sends `$acceptDefaultProfile`, so `RefreshTerminalProviders` and `RegisterDefaultTerminalProfile` return without touching the snapshot or the override.
 * - `TerminalData` for an extension instance with a `customPtyImplementation` is also written directly to `instance.xterm.raw` (such instances have no `LocalTerminalBackend._ptys` entry); output that arrives before `xterm.raw.write` exists is buffered per terminal and flushed by a bounded 50 ms retry (and on instance wiring). `TerminalExit` disposes that instance and drops its buffer; `localPty`-backed instances keep the existing channel path.
 * - Shell integration data during an in-flight execution (between OSC 633 `C` and `D`) is forwarded to Cocoon as `$shellExecutionData` `{ id, data }`; `EnvJSON` and `EnvSingleStart`/`EnvSingleEntry`/`EnvSingleEnd` sequences are parsed into `$shellEnvChange` `{ id, shellEnvKeys, shellEnvValues, isTrusted }`. The native terminal create payload carries `shellIntegrationNonce` (Mountain generates it and passes `VSCODE_NONCE` to the shell); the bridge remembers it per terminal and sets `isTrusted: true` only when the sequence's nonce matches, otherwise `false`. Env sequence parsing strips the nonce argument from the key/value pairs.
 * - `TerminalData` whose string contains `\x1b]633;` is scanned for OSC 633 `A`/`B`/`C`/`D`/`E`/`P` sequences and reported through `MountainIPCInvoke` methods `localPty:setShellIntegrationActive`, `localPty:setInteracted`, `localPty:setCwd`, `localPty:shellExecutionStart` and `localPty:shellExecutionEnd`.
 * - `WorkSpacesChanged` relays `cel:workspaces:changed` with `{ added, folders, removed }`.
 * - `MUST NOT` let a handler throw: every service access and Tauri call is wrapped and failures are swallowed.
 * - `MUST` wire `__CEL_SERVICES__.Terminal.onDidChangeActiveInstance` (sending `localPty:setActive` with the instance id or `null`) immediately when the service exists, else once on the next workbench readiness event (`cel:services-ready` / `cel:workbench-ready`).
 *
 * ## Limits
 *
 * - Does not validate payload shapes: fields are read through casts and may be `undefined`.
 * - The workbench-readiness retry listeners go through the shared `OnServicesReady` helper (once by default) and remove themselves when they fire; the `onDidChangeActiveInstance` subscription stays for the page lifetime because the bridge has no uninstall path.
 * - `IntegrationActivated`, `InteractedTerminals` and `InflightExecution` are sticky per terminal id while it is live and are cleared by `ForgetTerminalState` on `TerminalExit`; other terminal tracking is best effort for the page lifetime.
 * - Buffers an OSC 633 sequence split across terminal data chunks only when the chunk ends inside an unterminated `\x1b]` sequence (up to 8 KB); a tail larger than that is dropped rather than buffered. A `633;D` without an exit code still reports `-1`.
 * - `refreshProperty` throws and `updateProperty` resolves without effect, matching vanilla `extHostTerminalService.ts`, which rejects `refreshProperty` for extension-owned terminals; `sendSignal`/`setUnicodeVersion` are no-ops.
 * - Retries idempotent terminal-state `MountainIPCInvoke` calls (`localPty:setShellIntegrationActive`, `setInteracted`, `setCwd`, `shellExecutionStart`, `shellExecutionEnd`, `setActive`) up to three attempts with 200 ms/400 ms backoff; other reverse calls still discard a failed invoke. Provider snapshot refresh retries once after 250 ms.
 * - Does not surface a failed `executeCommand`; the result's `catch` is swallowed.
 * - Extension-instance tracking is best effort: an instance that does not
 *   expose the workbench events (or whose `instanceId` is not numeric) is
 *   skipped, and the `ExtensionTerminalIDs` set is populated only by
 *   `TerminalCreate` payloads for the page lifetime (cleared on `TerminalExit`).
 * - Pending custom-PTY output is retried for ~30 s (600 x 50 ms); the buffer
 *   is kept after the retry budget so a later output chunk or instance wiring
 *   can still flush it, but a terminal whose `xterm.raw` never appears and
 *   receives no further output keeps its buffer for the page lifetime.
 * - Output that arrives before `sky://terminal/create` is kept in a per-id
 *   pre-create buffer (trailing 64 KB) and only moved into the custom-PTY
 *   buffer for extension-PTY creates; native-terminal output still relies on
 *   the `localPty` channel.
 * - The custom-PTY child process reports `pid: 0` and an empty `cwd` as ready;
 *   `getCwd()`/`getInitialCwd()` stay pending until the ext host sends the
 *   matching `$sendProcessProperty` (`cwd`/`initialCwd`) through
 *   `sky://terminal/property-changed`.
 * - Terminal provider callbacks have no dedicated push wire: a provider
 *   registered by Cocoon after the last `Terminal.GetProviders` refresh is
 *   picked up on the next terminal create/instance/active change, the
 *   services-ready event, or `ITerminalProfileService.onDidChangeAvailableProfiles`
 *   (profile providers); `stopLinkProvider` is not mirrored by disposing the
 *   eager link provider (the ext host answers `[]` instead).
 * - `$acceptProcessRequestLatency` is not emitted: compiled
 *   `mainThreadTerminalService.js` has no caller. `$acceptProcessAckDataEvent`
 *   is sent only for custom-PTY extension terminals whose workbench
 *   `acknowledgeDataEvent` is invoked.
 * - Quick-fix provider callbacks only run when the workbench has a matching
 *   `terminalQuickFixes` selector registered; Land's workbench extension-point
 *   processing may leave providers pending.
 * - Profile entries created from the snapshot use the provider id as title
 *   (the snapshot carries no `title`/`icon`/`color` metadata); `contributes.terminal`
 *   metadata processing still stays with the workbench extension point.
 * - The built-in `land.default` provider is not in Mountain's
 *   `ProviderRegistration`; it is driven by the snapshot's `defaultProfile`
 *   field and is never pruned while that field is present. `overrideDefaultProfile`
 *   and `registerInternalContributedProfile` are optional workbench methods:
 *   when absent the profile is still registered as a provider but may not be
 *   selected as the programmatic default.
 * - A provider registered after the last `Terminal.GetProviders` refresh
 *   (including a profile provider registered by lazy `onTerminalProfile`
 *   activation during the same `createContributedTerminalProfile` call) is
 *   picked up only on the next refresh; the workbench may report "No terminal
 *   profile provider registered" for that call.
 * - Provider registration is best effort in the non-native fallback; a missing
 *   service records an error in `__CEL_TERMINAL_PROVIDER_STATE__.errors` and
 *   disables that family. Under native RPC stock `MainThreadTerminalService`
 *   owns link/completion/quick-fix/profile providers, and the bridge's
 *   provider/profile/instance-notification paths are skipped.
 * - Fallback link/completion callbacks rely on `HostIDOfInstance`: it resolves
 *   the Mountain host id by ext-host terminal id or by the OS process id
 *   announced on `TerminalCreate`; only a terminal whose process id is not yet
 *   known falls back to the workbench instance id.
 * - Under native RPC the stock renderer's shell integration addon forwards
 *   `$shellEnvChange` (trusted when the OSC 633 nonce matches the workbench
 *   nonce Mountain reused as `VSCODE_NONCE`). The fallback Sky parser trusts a
 *   sequence only when it carries the nonce Mountain injected for that
 *   terminal; a terminal whose create payload predates the nonce (or a shell
 *   whose script does not emit it) stays untrusted.
 * - Selection is forwarded for every terminal with a numeric instance id; the
 *   workbench may emit it before Cocoon has processed `$acceptTerminalOpened`,
 *   in which case the reverse route answers `UnknownTerminalID` and the bridge
 *   ignores the rejection.
 *
 * Because: each channel has one handler and grouping them here avoids sprawling across eleven tiny files.
 */
import { CelServiceKey, ReadCelService } from "./Services.Registry.js";
import {
	ScheduleTimeout,
	Sleep,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { SkyTerminalAdapter } from "../../../Generated/Bridge/SkyBridgeAdapters/Terminal.js";

import { HostInvoke } from "../../Polyfill/Host.js";

import { Relay } from "./Relay.js";

import { OnServicesReady } from "./ServiceReadiness.js";


/** Result of `executeCommand` as seen here: only an optional `catch` is used. */
type ExecResult = { catch?: (handler: () => unknown) => unknown };

/** Minimal workbench shape needed to run a command by id. */
interface Workbench {
	/** Command service; `executeCommand` is the only method used. */
	commands: { executeCommand: (id: string, ...args: unknown[]) => unknown };
}

/** Minimal terminal instance shape used by the extension-PTY forwarding. */
interface TerminalInstanceLike {
	instanceId?: number;

	selection?: string;

	title?: string;

	shellType?: string;

	cols?: number;

	rows?: number;

	maxCols?: number;

	maxRows?: number;

	processId?: number;

	shellLaunchConfig?: {
		customPtyImplementation?: unknown;

		extHostTerminalId?: string;

		isExtensionCustomPtyTerminal?: boolean;
	};

	onDidInputData?: (Callback: (Data: string) => void) => unknown;

	onDimensionsChanged?: (Callback: () => void) => unknown;

	onMaximumDimensionsChanged?: (Callback: () => void) => unknown;

	onTitleChanged?: (Callback: (Instance: unknown) => void) => unknown;

	onDidChangeShellType?: (Callback: () => void) => unknown;

	dispose?: () => void;

	rename?: (Title: string) => void;

	xterm?: { raw?: { write?: (Data: string) => void } };
}

/** Minimal `ITerminalChildProcess` shape the workbench consumes for a custom PTY. */
interface TerminalChildProcessLike {
	acknowledgeDataEvent: (CharCount: number) => void;

	clearBuffer: () => void;

	getCwd: () => Promise<string>;

	getInitialCwd: () => Promise<string>;

	id: number;

	input: (Data: string) => void;

	onAcknowledgeDataEvent: (Callback: (Count: number) => void) => unknown;

	onBinary: (Callback: (Data: string) => void) => unknown;

	onDidChangeProperty: (Callback: (Property: unknown) => void) => unknown;

	onInput: (Callback: (Data: string) => void) => unknown;

	onProcessData: (Callback: (Data: string) => void) => unknown;

	onProcessExit: (Callback: (Code: number | undefined) => void) => unknown;

	onProcessReady: (
		Callback: (Event: {
			pid: number;

			cwd: string;

			windowsPty?: undefined;
		}) => void,
	) => unknown;

	onRequestCwd: (Callback: () => void) => unknown;

	onRequestInitialCwd: (Callback: () => void) => unknown;

	onResize: (
		Callback: (Event: { cols: number; rows: number }) => void,
	) => unknown;

	onShutdown: (Callback: (Immediate: boolean) => void) => unknown;

	onStart: (Callback: () => void) => unknown;

	processBinary: (Data: string) => Promise<void>;

	refreshProperty: (Type: unknown) => Promise<unknown>;

	resize: (Cols: number, Rows: number) => void;

	sendSignal: (Signal: string) => void;

	setUnicodeVersion: (Version: "6" | "11") => Promise<void>;

	shouldPersist: boolean;

	shutdown: (Immediate: boolean) => void;

	start: () => Promise<undefined>;

	updateProperty: (Type: unknown, Value: unknown) => Promise<void>;
}

/** Minimal terminal service shape used by the extension-PTY forwarding. */
interface TerminalServiceLike {
	instances?: TerminalInstanceLike[];

	onDidChangeInstances?: (Callback: () => void) => unknown;

	onAnyInstanceSelectionChange?: (
		Callback: (Instance: TerminalInstanceLike) => void,
	) => unknown;

	createTerminal?: (Options: unknown) => Promise<TerminalInstanceLike>;
}

/** Minimal `ITerminalLinkProviderService` shape exposed by `CELExposeAccessor`. */
interface TerminalLinkProviderServiceLike {
	registerLinkProvider: (Provider: unknown) => { dispose?: () => void };
}

/** Minimal `ITerminalCompletionService` shape exposed by `CELExposeAccessor`. */
interface TerminalCompletionServiceLike {
	registerTerminalCompletionProvider: (
		ExtensionIdentifier: string,

		ID: string,

		Provider: unknown,
		...TriggerCharacters: string[]
	) => { dispose?: () => void };
}

/** Minimal `ITerminalQuickFixService` shape exposed by `CELExposeAccessor`. */
interface TerminalQuickFixServiceLike {
	registerQuickFixProvider: (
		ID: string,

		Provider: unknown,
	) => { dispose?: () => void };
}

/** Minimal `ITerminalProfileService` shape exposed by `CELExposeAccessor`. */
interface TerminalProfileServiceLike {
	registerTerminalProfileProvider: (
		ExtensionIdentifier: string,

		ID: string,

		Provider: unknown,
	) => { dispose?: () => void };

	registerInternalContributedProfile?: (Profile: {
		extensionIdentifier: string;

		id: string;

		title: string;
	}) => { dispose?: () => void };

	overrideDefaultProfile?: (
		ExtensionIdentifier: string,

		ID: string,
	) => { dispose?: () => void };
}

/**
 * Register the progress, terminal and workspace handlers on the shared Sky bridge.
 *
 * Upstream `MainThreadTerminalService` receives raw ext-host terminal frames
 * via Cocoon's reply relay and owns extension terminals, profile/completion/
 * quick-fix providers and shell-integration forwarding. Sky keeps the DOM
 * `cel:terminal:*` relays and Mountain-native default profile path, but does
 * not create a second workbench terminal instance or provider. The yield
 * decision is the generated `SkyTerminalAdapter.NativeExtensionHostOwns()`
 * policy consequence of the ownership rows (runtime native-RPC gate;
 * non-native shells keep the Sky terminal path).
 */
export default async (Dependencies: {
	Register: (
		Channel: string,

		Handler: (Payload: unknown) => void,
	) => Promise<void>;

	GetWorkbench: () => Workbench | null;

	ShowProgress: (ID: string, Title?: string, Cancellable?: boolean) => void;

	UpdateProgress: (ID: string, Message?: string, Increment?: number) => void;

	DismissProgress: (ID: string) => void;
}): Promise<void> => {
	const {
		Register,

		GetWorkbench,

		ShowProgress,

		UpdateProgress,

		DismissProgress,
	} = Dependencies;

	// Cancellable progress goes through `IProgressService.withProgress`
	// directly: its third argument (`onDidCancel`) is the only workbench
	// hook for the notification's Cancel button, and the injected
	// `ShowProgress` helper does not surface it. Entries are tracked here
	// so update/complete/end route to the same workbench progress, and the
	// cancel click is forwarded to the extension host as a
	// `progress.cancel` notification keyed by the start handle.
	interface CancellableProgressEntry {
		Resolve: () => void;

		Report?: {
			report(Value: { message?: string; increment?: number }): void;
		};

		Pending?: { message?: string; increment?: number };
	}

	/** Tracked cancellable progress entries keyed by progress id. */
	const CancellableProgress = new Map<string, CancellableProgressEntry>();

	/** Tell the extension host that the user cancelled the progress with this handle. */
	const NotifyProgressCancel = (Handle: string): void => {
		try {
			const Tauri = HostInvoke();

			if (typeof Tauri !== "function") return;

			Tauri("MountainIPCInvoke", {
				method: Channel.CocoonNotify,
				params: ["progress.cancel", { handle: Handle }],
			}).catch(() => {});
		} catch {
			/* swallow */
		}
	};

	/** Open a cancellable workbench notification; `false` when `IProgressService` is unavailable. */
	const StartCancellableProgress = (ID: string, Title?: string): boolean => {
		const Svc = ReadCelService<any>(CelServiceKey.Progress);

		if (typeof Svc?.withProgress !== "function") return false;

		try {
			// Reserve the entry so updates and cancellation arriving before the
			// task callback runs still resolve to this progress. The captured
			// identity keeps stale callbacks from touching a reused id.
			const Entry: CancellableProgressEntry = { Resolve: () => {} };

			CancellableProgress.set(ID, Entry);

			const Started = Svc.withProgress(
				{
					cancellable: true,
					// 15 = ProgressLocation.Notification.
					location: 15,
					title: Title ?? "Working...",
				},

				(Report: {
					report(Value: {
						message?: string;

						increment?: number;
					}): void;
				}) =>
					new Promise<void>((Resolve) => {
						if (CancellableProgress.get(ID) !== Entry) {
							// Completed or cancelled before the task ran.
							Resolve();

							return;
						}

						Entry.Resolve = Resolve;

						Entry.Report = Report;

						const Pending = Entry.Pending;

						Entry.Pending = undefined;

						if (Pending) {
							try {
								Report.report(Pending);
							} catch {
								/* swallow */
							}
						}
					}),

				() => {
					if (CancellableProgress.get(ID) !== Entry) return;

					CancellableProgress.delete(ID);

					NotifyProgressCancel(ID);

					try {
						Entry.Resolve();
					} catch {
						/* swallow */
					}
				},
			);

			void Promise.resolve(Started).catch(() => {
				if (CancellableProgress.get(ID) === Entry) {
					CancellableProgress.delete(ID);

					try {
						Entry.Resolve();
					} catch {
						/* swallow */
					}
				}
			});

			return true;
		} catch {
			const Entry = CancellableProgress.get(ID);

			if (Entry) {
				CancellableProgress.delete(ID);

				try {
					Entry.Resolve();
				} catch {
					/* swallow */
				}
			}

			return false;
		}
	};

	/** Resolve and drop a tracked cancellable entry; `false` when the id is not tracked. */
	const EndCancellableProgress = (ID: string): boolean => {
		const Entry = CancellableProgress.get(ID);

		if (!Entry) return false;

		CancellableProgress.delete(ID);

		try {
			Entry.Resolve();
		} catch {
			/* swallow */
		}

		return true;
	};

	/** Start a progress item; shared by `ProgressStart`, `ProgressBegin` and `NotificationProgressBegin`. */
	const HandleProgressStart = (Raw: unknown): void => {
		const { id, handle, title, cancellable } = Raw as {
			id?: string;

			handle?: string | number;

			title?: string;

			cancellable?: boolean;
		};

		const ID = String(id ?? handle ?? "");

		if (cancellable === true && StartCancellableProgress(ID, title)) return;

		ShowProgress(ID, title, cancellable);
	};

	/** Report progress; shared by `ProgressUpdate`, `ProgressReport` and `NotificationProgressUpdate`. */
	const HandleProgressUpdate = (Raw: unknown): void => {
		const { id, handle, message, increment } = Raw as {
			id?: string;

			handle?: string | number;

			message?: string;

			increment?: number;
		};

		const ID = String(id ?? handle ?? "");

		const Entry = CancellableProgress.get(ID);

		if (Entry) {
			if (Entry.Report) {
				try {
					Entry.Report.report({ increment, message });
				} catch {
					/* swallow */
				}
			} else {
				// The task callback has not run yet; replay this report when it
				// attaches instead of dropping the update.
				Entry.Pending = { increment, message };
			}

			return;
		}

		UpdateProgress(ID, message, increment);
	};

	/** Finish a progress item; shared by `ProgressComplete`, `ProgressEnd` and `NotificationProgressEnd`. */
	const HandleProgressEnd = (Raw: unknown): void => {
		const { id, handle } = Raw as {
			id?: string;

			handle?: string | number;
		};

		const ID = String(id ?? handle ?? "");

		if (EndCancellableProgress(ID)) return;

		DismissProgress(ID);
	};

	await Register(SkyEvent.ProgressStart, HandleProgressStart);

	// Mountain's `ProgressBegin` (`sky://progress/begin`) carries
	// `{ id, location, title, cancellable }`; the location is ignored.
	await Register(SkyEvent.ProgressBegin, HandleProgressStart);

	await Register(SkyEvent.ProgressUpdate, HandleProgressUpdate);

	// Mountain's `ProgressReport` (`sky://progress/report`) carries
	// `{ id, increment, message }` and reports into the same entry.
	await Register(SkyEvent.ProgressReport, HandleProgressUpdate);

	await Register(SkyEvent.ProgressComplete, HandleProgressEnd);

	// `sky://progress/end` is a separate SkyEvent (SkyEvent::ProgressEnd)
	// emitted by Mountain's Wind-IPC progress handlers. Without this handler
	// Wind-initiated progress bars never dismiss in Sky.
	await Register(SkyEvent.ProgressEnd, HandleProgressEnd);

	// Mountain's notification progress channels carry the same payload shapes
	// (`{ id, title, cancellable }`, `{ id, increment, message }`, `{ id }`);
	// route them into the workbench progress handlers instead of the plain
	// DOM relays that previously lived in `InstallSimpleRelays`.
	await Register(SkyEvent.NotificationProgressBegin, HandleProgressStart);

	await Register(SkyEvent.NotificationProgressUpdate, HandleProgressUpdate);

	await Register(SkyEvent.NotificationProgressEnd, HandleProgressEnd);

	/** Execute a workbench command by id, discarding its promise and any rejection. */
	const TerminalCommand = (ID: string): void => {
		const Result = GetWorkbench()?.commands.executeCommand(
			ID,
		) as ExecResult;

		Result?.catch?.(() => undefined);
	};

	await Register(SkyEvent.TerminalShow, () =>
		TerminalCommand("workbench.action.terminal.focus"),
	);

	await Register(SkyEvent.TerminalHide, () =>
		TerminalCommand("workbench.action.closePanel"),
	);

	/** Build a handler that relays its payload under the named `cel:*` DOM event. */
	const TerminalDispatch = (Type: string) => (Detail: unknown) => {
		Relay(Type, Detail);
	};

	/** Terminal ids announced as extension-owned by `TerminalCreate`. */
	const ExtensionTerminalIDs = new globalThis.Set<number>();

	/** Shell-integration nonce announced by `TerminalCreate`, keyed by host terminal id. */
	const ShellIntegrationNonces = new globalThis.Map<number, string>();

	/** Terminal ids announced as extension-PTY (custom pseudoterminal) terminals. */
	const ExtensionPTYIDs = new globalThis.Set<number>();

	/** Extension terminal ids whose workbench instance is being disposed after exit. */
	const ClosingTerminals = new globalThis.Set<number>();

	/** Workbench instances the bridge created itself (input is forwarded by the child process). */
	const BridgeCreatedInstances = new globalThis.WeakSet<object>();

	/** Workbench instances created for extension terminals, keyed by host terminal id. */
	const HostInstances = new globalThis.Map<number, TerminalInstanceLike>();

	/** Mountain host terminal id for a workbench instance id. */
	const HostIDByInstanceID = new globalThis.Map<number, number>();

	/** Mountain host terminal id for an OS process id announced on `TerminalCreate`. */
	const HostIDByProcessID = new globalThis.Map<number, number>();

	/** Mountain host terminal id for an extension host terminal id. */
	const HostIDByExtHostTerminalID = new globalThis.Map<string, number>();

	/** Custom-PTY output buffered until the instance's `xterm.raw` exists. */
	const PendingOutput = new globalThis.Map<number, string[]>();

	/** Output that arrived before `sky://terminal/create` announced the terminal (bounded per id). */
	const EarlyOutput = new globalThis.Map<number, string>();

	/** Bounded retry counter for the pending-output flush loop, keyed by host id. */
	const PendingOutputRetries = new globalThis.Map<number, number>();

	/** Pending cwd resolvers from the custom-PTY child process, keyed by host id. */
	const PendingCWDResolvers = new globalThis.Map<
		number,
		Array<(Value: string) => void>
	>();

	/** Pending initial-cwd resolvers from the custom-PTY child process. */
	const PendingInitialCWDResolvers = new globalThis.Map<
		number,
		Array<(Value: string) => void>
	>();

	/** Whether every EnvSingle entry of the current batch matched the terminal nonce. */
	const PendingShellEnvTrusted = new globalThis.Map<number, boolean>();

	/** Terminals with a shell execution in flight (between OSC 633 `C` and `D`). */
	const ActiveExecutions = new globalThis.Set<number>();

	/** Per-terminal env map accumulated from OSC 633 `EnvSingleEntry` sequences. */
	const PendingShellEnv = new globalThis.Map<
		number,
		globalThis.Map<string, string>
	>();

	/** Sends one `cocoon:notify` through Mountain's generic reverse bridge. */
	const CocoonNotify = (Method: string, Payload: unknown): void => {
		try {
			const Tauri = HostInvoke();

			if (typeof Tauri !== "function") return;

			Tauri("MountainIPCInvoke", {
				method: Channel.CocoonNotify,
				params: [Method, Payload],
			}).catch(() => {});
		} catch {
			/* swallow */
		}
	};

	/**
	 * Sends one idempotent `MountainIPCInvoke` call with bounded retries.
	 * Returns whether an attempt succeeded; never throws.
	 */
	const InvokeMountainWithRetry = async (
		Method: string,

		Params: unknown,

		Attempts = 3,
	): Promise<boolean> => {
		for (let Attempt = 0; Attempt < Attempts; Attempt += 1) {
			try {
				const Tauri = HostInvoke();

				if (typeof Tauri !== "function") return false;

				await Tauri("MountainIPCInvoke", {
					method: Method,
					params: Params,
				});

				return true;
			} catch {
				if (Attempt + 1 < Attempts) {
					await Sleep(SystemClock, 200 * (Attempt + 1));
				}
			}
		}

		return false;
	};

	/** Terminal provider callback lifecycle phases. */
	type TerminalProviderPhase =
		"ProviderRegistered" | "Requested" | "Reply" | "Activated";

	/**
	 * Per-provider callback state keyed by `link`, `completion:<id>`,
	 * `quickFix:<id>` or `profile:<id>`. The transition sequence is
	 * ProviderRegistered -> Requested -> Reply -> Activated (completion and
	 * quick-fix callbacks end at Reply because they have no activation step).
	 */
	const ProviderStates = new globalThis.Map<
		string,
		{ phase: TerminalProviderPhase; error?: string }
	>();

	/** Disposables for the providers registered into the workbench services. */
	const ProviderDisposables = new globalThis.Map<
		string,
		{ dispose?: () => void }
	>();

	/** Disposables for contributed-profile entries created from the snapshot. */
	const ProfileEntries = new globalThis.Map<
		string,
		{ dispose?: () => void }
	>();

	/** Explicit provider registration/callback errors, keyed like ProviderStates. */
	const ProviderErrors = new globalThis.Map<string, string>();

	/** Records one provider phase transition, preserving any prior error. */
	const MarkProviderState = (
		Key: string,

		Phase: TerminalProviderPhase,
	): void => {
		const Previous = ProviderStates.get(Key);

		ProviderStates.set(Key, {
			error: Phase === "Requested" ? Previous?.error : undefined,
			phase: Phase,
		});

		if (Phase !== "Requested") {
			ProviderErrors.delete(Key);
		}
	};

	/** Records an explicit provider error and logs it; never throws. */
	const ReportProviderError = (Key: string, Message: string): void => {
		try {
			ProviderErrors.set(Key, Message);

			const Previous = ProviderStates.get(Key);

			ProviderStates.set(Key, {
				error: Message,
				phase: Previous?.phase ?? "ProviderRegistered",
			});

			console.warn(`[Sky][terminal-provider] ${Message}`);
		} catch {
			/* swallow */
		}
	};

	/** Sends one `cocoon:request` through Mountain's generic reverse bridge. */
	const CocoonRequest = async (
		Method: string,

		Payload: unknown,
	): Promise<{ ok: boolean; value?: any }> => {
		try {
			const Tauri = HostInvoke();

			if (typeof Tauri !== "function") {
				return { ok: false };
			}

			return {
				ok: true,

				value: await Tauri("MountainIPCInvoke", {
					method: Channel.CocoonRequest,
					params: [Method, Payload],
				}),
			};
		} catch {
			return { ok: false };
		}
	};

	/** Runs one Mountain Track effect through the `DispatchFrontendCommand` Tauri command. */
	const MountainEffect = async (
		Method: string,

		Argument: unknown,
	): Promise<{ ok: boolean; value?: any }> => {
		for (let Attempt = 0; Attempt < 2; Attempt += 1) {
			try {
				const Tauri = HostInvoke();

				if (typeof Tauri !== "function") return { ok: false };

				return {
					ok: true,

					value: await Tauri("DispatchFrontendCommand", {
						Argument,

						Command: Method,

						argument: Argument,

						command: Method,
					}),
				};
			} catch {
				if (Attempt === 0) {
					await Sleep(SystemClock, 250);
				}
			}
		}

		return { ok: false };
	};

	/**
	 * Registers the single workbench terminal-link provider when
	 * `ITerminalLinkProviderService` is exposed. `provideLinks` sends
	 * `$provideLinks` with the Mountain host terminal id and maps the returned
	 * DTOs to workbench links whose `activate` sends `$activateLink`.
	 */
	const RegisterTerminalLinkProvider = (): void => {
		if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

		try {
			const Service = ReadCelService<any>(CelServiceKey.TerminalLinkProvider) as TerminalLinkProviderServiceLike | undefined;

			if (
				!Service ||
				typeof Service.registerLinkProvider !== "function"
			) {
				ReportProviderError(
					"link",

					"ITerminalLinkProviderService is not exposed on __CEL_SERVICES__; terminal link callbacks are disabled",
				);

				return;
			}

			if (ProviderDisposables.has("link")) return;

			ProviderDisposables.set(
				"link",

				Service.registerLinkProvider({
					provideLinks: async (
						Instance: TerminalInstanceLike,

						Line: string,
					) => {
						const HostID = HostIDOfInstance(Instance);

						if (!HostID) {
							ReportProviderError(
								"link",

								"provideLinks called without a Mountain host terminal id",
							);

							return [];
						}

						MarkProviderState("link", "Requested");

						const Result = await CocoonRequest("$provideLinks", {
							id: HostID,
							line: typeof Line === "string" ? Line : "",
						});

						if (!Result.ok) {
							ReportProviderError("link", "$provideLinks failed");

							return [];
						}

						MarkProviderState("link", "Reply");

						return (
							Array.isArray(Result.value)
								? Result.value
								: Array.isArray(Result.value?.value)
									? Result.value.value
									: []
						).map((DTO: any) => ({
							activate: () => {
								MarkProviderState("link", "Activated");

								CocoonNotify("$activateLink", {
									id: HostID,
									linkID: DTO?.id,
								});
							},

							id: DTO?.id,

							label:
								typeof DTO?.label === "string" ? DTO.label : "",

							length:
								typeof DTO?.length === "number"
									? DTO.length
									: 0,

							startIndex:
								typeof DTO?.startIndex === "number"
									? DTO.startIndex
									: 0,
						}));
					},
				}) ?? {},
			);

			MarkProviderState("link", "ProviderRegistered");
		} catch (Error) {
			ReportProviderError(
				"link",

				`registerLinkProvider failed: ${String((Error as any)?.message ?? Error)}`,
			);
		}
	};

	/**
	 * Registers one workbench terminal-completion provider for a Cocoon
	 * provider. `provideCompletions` sends `$provideTerminalCompletions` with
	 * the provider id and `{ commandLine, cursorIndex }`, then maps the
	 * ext-host `TerminalCompletionList` the same way the vanilla main thread
	 * does (prefixed `provider`, preserved `resourceOptions`).
	 */
	const RegisterTerminalCompletionProvider = (Entry: {
		providerId: string;

		extensionId?: string;

		triggerCharacters?: unknown;
	}): void => {
		if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

		const Key = `completion:${Entry.providerId}`;

		try {
			const Service = ReadCelService<any>(CelServiceKey.TerminalCompletion) as
				TerminalCompletionServiceLike | undefined;

			if (
				!Service ||
				typeof Service.registerTerminalCompletionProvider !== "function"
			) {
				ReportProviderError(
					Key,

					"ITerminalCompletionService is not exposed on __CEL_SERVICES__; terminal completion callbacks are disabled",
				);

				return;
			}

			if (ProviderDisposables.has(Key)) return;

			const Provider = {
				id: Entry.providerId,

				provideCompletions: async (
					CommandLine: string,

					CursorIndex: number,
				) => {
					MarkProviderState(Key, "Requested");

					const Result = await CocoonRequest(
						"$provideTerminalCompletions",

						{
							id: Entry.providerId,

							options: {
								commandLine:
									typeof CommandLine === "string"
										? CommandLine
										: "",

								cursorIndex:
									typeof CursorIndex === "number"
										? CursorIndex
										: 0,
							},
						},
					);

					if (!Result.ok) {
						ReportProviderError(
							Key,

							"$provideTerminalCompletions failed",
						);

						return undefined;
					}

					MarkProviderState(Key, "Reply");

					const Reply = Result.value;

					if (!Reply) return undefined;

					const Mapped = (
						Array.isArray(Reply.items)
							? Reply.items
							: Array.isArray(Reply)
								? Reply
								: []
					).map((Item: any) => ({
						provider: `ext:${Entry.providerId}`,
						...Item,
					}));

					if (Reply.resourceOptions) {
						const { cwd, globPattern, ...Rest } =
							Reply.resourceOptions;

						return {
							items: Mapped,

							resourceOptions: { ...Rest, cwd, globPattern },
						};
					}

					return Mapped;
				},
			};

			const TriggerCharacters = Array.isArray(Entry.triggerCharacters)
				? (Entry.triggerCharacters.filter(
						(Each: unknown) => typeof Each === "string",
					) as string[])
				: [];

			ProviderDisposables.set(
				Key,

				Service.registerTerminalCompletionProvider(
					Entry.extensionId || Entry.providerId,

					Entry.providerId,

					Provider,
					...TriggerCharacters,
				) ?? {},
			);

			MarkProviderState(Key, "ProviderRegistered");
		} catch (Error) {
			ReportProviderError(
				Key,

				`registerTerminalCompletionProvider failed: ${String((Error as any)?.message ?? Error)}`,
			);
		}
	};

	/**
	 * Converts one ext-host quick-fix DTO into the workbench
	 * `ITerminalQuickFix` shape (`id`, `type`, `source`, plus the DTO fields;
	 * a URI is revived through the exposed workbench URI class).
	 */
	const ParseTerminalQuickFix = (
		ProviderID: string,

		ExtensionID: string,

		Fix: any,
	): any => {
		if (!Fix || typeof Fix !== "object") return undefined;

		const FixCopy = { ...Fix };

		let Type = 0; // TerminalQuickFixType.TerminalCommand

		if (FixCopy.uri) {
			try {
				const URIType = ReadCelService<any>(CelServiceKey.URI);

				if (typeof URIType?.revive === "function") {
					FixCopy.uri = URIType.revive(FixCopy.uri);
				}
			} catch {
				/* keep the raw URI component object */
			}

			Type = 1; // TerminalQuickFixType.Opener
		} else if (FixCopy.id !== undefined) {
			Type = 3; // TerminalQuickFixType.VscodeCommand
		}

		return { id: ProviderID, type: Type, source: ExtensionID, ...FixCopy };
	};

	/**
	 * Registers one workbench terminal quick-fix provider for a Cocoon
	 * provider. The workbench calls `provideTerminalQuickFixes` with the
	 * finished command, output lines and selector options; this mirrors the
	 * vanilla main-thread matching (`commandLineMatcher` + `outputMatcher`)
	 * and sends `$provideTerminalQuickFixes` with the match result.
	 */
	const RegisterTerminalQuickFixProvider = (Entry: {
		providerId: string;

		extensionId?: string;
	}): void => {
		if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

		const Key = `quickFix:${Entry.providerId}`;

		try {
			const Service = ReadCelService<any>(CelServiceKey.TerminalQuickFix) as
				TerminalQuickFixServiceLike | undefined;

			if (
				!Service ||
				typeof Service.registerQuickFixProvider !== "function"
			) {
				ReportProviderError(
					Key,

					"ITerminalQuickFixService is not exposed on __CEL_SERVICES__; terminal quick-fix callbacks are disabled",
				);

				return;
			}

			if (ProviderDisposables.has(Key)) return;

			const Provider = {
				provideTerminalQuickFixes: async (
					TerminalCommand: any,

					Lines: string[] | undefined,

					Options: any,
				) => {
					try {
						if (!Options || typeof Options !== "object") {
							return undefined;
						}

						if (
							Array.isArray(Options.outputMatcher) &&
							Options.outputMatcher.length > 40
						) {
							Options.outputMatcher.length = 40;
						}

						if (!Options.commandLineMatcher) return undefined;

						const CommandLine =
							typeof TerminalCommand?.command === "string"
								? TerminalCommand.command
								: "";

						const CommandLineMatch = CommandLine.match(
							Options.commandLineMatcher,
						);

						if (!CommandLineMatch || !Array.isArray(Lines)) {
							return undefined;
						}

						let OutputMatch: any;

						const OutputMatcher = Options.outputMatcher;

						if (OutputMatcher) {
							const Match = Lines.join("\n").match(
								OutputMatcher.lineMatcher,
							);

							if (Match) {
								OutputMatch = {
									outputLines: Lines,

									regexMatch: Match,
								};
							}
						}

						if (!OutputMatch) return undefined;

						MarkProviderState(Key, "Requested");

						const Result = await CocoonRequest(
							"$provideTerminalQuickFixes",

							{
								id: Entry.providerId,

								matchResult: {
									commandLine: CommandLine,
									commandLineMatch: CommandLineMatch,
									outputMatch: OutputMatch,
								},
							},
						);

						if (!Result.ok) {
							ReportProviderError(
								Key,

								"$provideTerminalQuickFixes failed",
							);

							return undefined;
						}

						MarkProviderState(Key, "Reply");

						if (!Result.value) return undefined;

						const IsArray = Array.isArray(Result.value);

						const Parsed = (IsArray ? Result.value : [Result.value])
							.map((Fix: any) =>
								ParseTerminalQuickFix(
									Entry.providerId,

									Entry.extensionId ?? "",

									Fix,
								),
							)
							.filter(Boolean);

						return IsArray ? Parsed : Parsed[0];
					} catch {
						return undefined;
					}
				},
			};

			ProviderDisposables.set(
				Key,

				Service.registerQuickFixProvider(
					Entry.providerId,

					Provider,
				) ?? {},
			);

			MarkProviderState(Key, "ProviderRegistered");
		} catch (Error) {
			ReportProviderError(
				Key,

				`registerQuickFixProvider failed: ${String((Error as any)?.message ?? Error)}`,
			);
		}
	};

	/**
	 * Registers one workbench terminal-profile provider for a Cocoon
	 * provider. `createContributedTerminalProfile` sends
	 * `$createContributedProfileTerminal` with the provider id and options;
	 * the ext host creates the terminal through its own `$createTerminal`
	 * path, so the reply is usually `undefined` and `Activated` is recorded
	 * once the request settled without a transport error.
	 */
	const RegisterTerminalProfileProvider = (Entry: {
		providerId: string;

		extensionId?: string;
	}): void => {
		if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

		const Key = `profile:${Entry.providerId}`;

		try {
			const Service = ReadCelService<any>(CelServiceKey.TerminalProfile) as
				TerminalProfileServiceLike | undefined;

			if (
				!Service ||
				typeof Service.registerTerminalProfileProvider !== "function"
			) {
				ReportProviderError(
					Key,

					"ITerminalProfileService is not exposed on __CEL_SERVICES__; terminal profile callbacks are disabled",
				);

				return;
			}

			if (ProviderDisposables.has(Key)) return;

			const Provider = {
				createContributedTerminalProfile: async (Options: unknown) => {
					MarkProviderState(Key, "Requested");

					const Result = await CocoonRequest(
						"$createContributedProfileTerminal",

						{
							id: Entry.providerId,
							options: Options ?? {},
						},
					);

					if (!Result.ok) {
						ReportProviderError(
							Key,

							"$createContributedProfileTerminal failed",
						);

						return undefined;
					}

					MarkProviderState(Key, "Reply");

					MarkProviderState(Key, "Activated");

					return Result.value;
				},
			};

			ProviderDisposables.set(
				Key,

				Service.registerTerminalProfileProvider(
					Entry.extensionId || "",

					Entry.providerId,

					Provider,
				) ?? {},
			);

			MarkProviderState(Key, "ProviderRegistered");
		} catch (Error) {
			ReportProviderError(
				Key,

				`registerTerminalProfileProvider failed: ${String((Error as any)?.message ?? Error)}`,
			);
		}
	};

	/**
	 * Creates the workbench contributed-profile entry for one profile provider
	 * so it appears in the terminal profile list. `registerInternalContributedProfile`
	 * is the non-persistent workbench API for entries that are not backed by a
	 * `contributes.terminal` contribution. The snapshot carries no title, so
	 * the provider id is used.
	 */
	const RegisterTerminalProfileEntry = (Entry: {
		providerId: string;

		extensionId?: string;

		title?: string;
	}): void => {
		if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

		const Key = `profile:${Entry.providerId}`;

		if (ProfileEntries.has(Key)) return;

		try {
			const Service = ReadCelService<any>(CelServiceKey.TerminalProfile) as
				| {
						registerInternalContributedProfile?: (Profile: {
							extensionIdentifier: string;

							id: string;

							title: string;
						}) => { dispose?: () => void };
				  }
				| undefined;

			const Register = Service?.registerInternalContributedProfile;

			if (typeof Register !== "function" || !Service) return;

			ProfileEntries.set(
				Key,

				Register.call(Service, {
					extensionIdentifier: Entry.extensionId || "",
					id: Entry.providerId,
					title:
						typeof Entry.title === "string" &&
						Entry.title.length > 0
							? Entry.title
							: Entry.providerId,
				}) ?? {},
			);
		} catch (Error) {
			ReportProviderError(
				Key,

				`registerInternalContributedProfile failed: ${String((Error as any)?.message ?? Error)}`,
			);
		}
	};

	/**
	 * Registers the built-in default terminal profile (`land.default`) from
	 * Mountain's resolved `defaultProfile` snapshot and makes it the
	 * workbench's programmatic default. The provider creates the terminal by
	 * sending `$createContributedProfileTerminal` with `id: "land.default"`,
	 * which Mountain answers with a native terminal spawned from the resolved
	 * shell. Re-running with the same profile is idempotent.
	 */
	const RegisterDefaultTerminalProfile = (Profile: {
		name?: string;

		path?: string;
	}): void => {
		if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

		const ProviderID = "land.default";

		const Key = `profile:${ProviderID}`;

		try {
			const Service = ReadCelService<any>(CelServiceKey.TerminalProfile) as
				TerminalProfileServiceLike | undefined;

			if (
				!Service ||
				typeof Service.registerTerminalProfileProvider !== "function"
			) {
				ReportProviderError(
					Key,

					"ITerminalProfileService is not exposed on __CEL_SERVICES__; the default terminal profile provider is disabled",
				);

				return;
			}

			const Title =
				typeof Profile.name === "string" && Profile.name.length > 0
					? Profile.name
					: "Default";

			if (!ProviderDisposables.has(Key)) {
				const Provider = {
					createContributedTerminalProfile: async (
						Options: unknown,
					) => {
						MarkProviderState(Key, "Requested");

						const Result = await MountainEffect(
							"Terminal.CreateContributedProfileTerminal",

							{
								options: Options ?? {},
								providerId: ProviderID,
							}
						);
					}
				}
			}
		} catch (Error) {
			ReportProviderError(
				Key,
				`createContributedTerminalProfile failed: ${String((Error as any)?.message ?? Error)}`,
			);
		}
	};
};
