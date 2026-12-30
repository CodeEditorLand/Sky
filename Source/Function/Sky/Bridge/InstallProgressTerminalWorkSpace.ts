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
 * - The `customPtyImplementation` child process drives the extension-PTY lifecycle: `start()` emits `onProcessReady` (`pid: 0`), `input(data)` sends `$acceptProcessInput` (every workbench write — typing, `sendText`, `runCommand`, the pre-launch queue — reaches the child process, so the instance `onDidInputData` listener skips bridge-created instances to avoid a double send), `shutdown(immediate)` sends `$acceptProcessShutdown` unless the instance is being disposed after exit, `getCwd()` / `getInitialCwd()` send `$acceptProcessRequestCwd` / `$acceptProcessRequestInitialCwd` and resolve from the `sky://terminal/property-changed` `cwd`/`initialCwd` property; `resize` stays a no-op because the instance `onDimensionsChanged` listener forwards `$acceptProcessResize`/`$acceptTerminalDimensions`; `acknowledgeDataEvent(charCount)` forwards `$acceptProcessAckDataEvent` for extension PTYs, and `$acceptProcessRequestLatency` has no workbench caller in the compiled workbench and is not sent.
 * - Terminal provider callbacks (non-native fallback only; stock `MainThreadTerminalService` registers link/completion/quick-fix/profile providers directly under native RPC): when `__CEL_SERVICES__` exposes `ITerminalLinkProviderService`/`ITerminalCompletionService`/`ITerminalQuickFixService`/`ITerminalProfileService` (Rest `CELExposeAccessor` publishes `TerminalLinkProvider`, `TerminalCompletion`, `TerminalQuickFix`, `TerminalProfile` and their `*Service` aliases), the bridge registers matching workbench providers and sends `cocoon:request` `$provideLinks`, `$provideTerminalCompletions`, `$provideTerminalQuickFixes` and `$createContributedProfileTerminal`, plus `cocoon:notify` `$activateLink`. The link provider is registered eagerly; completion/quick-fix/profile providers are refreshed from Mountain's `Terminal.GetProviders` snapshot at services-ready, terminal create, instance/active changes and `ITerminalProfileService.onDidChangeAvailableProfiles`; there is no polling timer (the coalesced catch-up after terminal create is a microtask). Each profile provider also creates a workbench contributed-profile entry through `ITerminalProfileService.registerInternalContributedProfile` (`{ extensionIdentifier, id, title }`, title defaulting to the provider id) and disposes it when the provider leaves the snapshot. `__CEL_TERMINAL_PROVIDER_STATE__` publishes `{ states, errors, refresh }`; each family tracks `ProviderRegistered -> Requested -> Reply -> Activated` (completion and quick-fix end at `Reply`). A missing service or a failed request records an explicit error in `errors` and logs `[Sky][terminal-provider] ...` instead of throwing.
 * - Default terminal profile provider (non-native fallback only): the snapshot's `defaultProfile` (`{ name, path, args, automationProfile }`, resolved by Mountain from `terminal.integrated.*` and platform defaults) registers a built-in `land.default` profile provider plus an internal contributed-profile entry titled with the resolved profile name. `createContributedTerminalProfile` calls Mountain's `Terminal.CreateContributedProfileTerminal` effect (`{ providerId: "land.default", options }`) through `DispatchFrontendCommand` — not Cocoon, because `land.default` has no extension-host provider — and Mountain spawns a native terminal from the resolved shell. `ITerminalProfileService.overrideDefaultProfile("", "land.default")` is called once so the workbench's programmatic default resolves to the same provider; an unchanged snapshot re-registers nothing and a failed service access records `profile:land.default` in `errors`. Under native RPC the workbench's own `ITerminalProfileResolverService` resolves the default profile (including contributed profiles) and stock `MainThreadTerminalService` sends `$acceptDefaultProfile`, so `RefreshTerminalProviders` and `RegisterDefaultTerminalProfile` return without touching the snapshot or the override.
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

import { CelServiceKey, ReadCelService } from "./Services.Registry.js";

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
		const Svc = ReadCelService(CelServiceKey.Progress);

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
			const Service = ReadCelService(
				CelServiceKey.TerminalLinkProvider,
			) as TerminalLinkProviderServiceLike | undefined;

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
			const Service = ReadCelService(CelServiceKey.TerminalCompletion) as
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
				const URIType = ReadCelService(CelServiceKey.URI);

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
			const Service = ReadCelService(CelServiceKey.TerminalQuickFix) as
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
			const Service = ReadCelService(CelServiceKey.TerminalProfile) as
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
			const Service = ReadCelService(CelServiceKey.TerminalProfile) as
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
			const Service = ReadCelService(CelServiceKey.TerminalProfile) as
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
							},
						);

						if (!Result.ok) {
							ReportProviderError(
								Key,

								"Terminal.CreateContributedProfileTerminal failed for land.default",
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
						"",

						ProviderID,

						Provider,
					) ?? {},
				);

				MarkProviderState(Key, "ProviderRegistered");
			}

			RegisterTerminalProfileEntry({
				extensionId: "",
				providerId: ProviderID,
				title: Title,
			});

			if (
				!ProviderDisposables.has("profile-override:land.default") &&
				typeof Service.overrideDefaultProfile === "function"
			) {
				ProviderDisposables.set(
					"profile-override:land.default",

					Service.overrideDefaultProfile(
						"",

						ProviderID,
					) ?? {},
				);
			}
		} catch (Error) {
			ReportProviderError(
				Key,

				`registerDefaultTerminalProfile failed: ${String((Error as any)?.message ?? Error)}`,
			);
		}
	};

	/** Whether one coalesced microtask provider refresh is pending. */
	let ProviderRefreshScheduled = false;

	/** Disposes and forgets workbench providers in one family that are no longer registered by Cocoon. */
	const PruneProviderFamily = (
		Prefix: string,

		Seen: globalThis.Set<string>,
	): void => {
		for (const [Key, Disposable] of [...ProviderDisposables.entries()]) {
			if (!Key.startsWith(Prefix) || Seen.has(Key)) continue;

			try {
				Disposable?.dispose?.();
			} catch {
				/* swallow */
			}

			ProviderDisposables.delete(Key);

			ProviderStates.delete(Key);

			ProviderErrors.delete(Key);
		}

		if (Prefix === "profile:") {
			for (const [Key, Disposable] of [...ProfileEntries.entries()]) {
				if (Seen.has(Key)) continue;

				try {
					Disposable?.dispose?.();
				} catch {
					/* swallow */
				}

				ProfileEntries.delete(Key);
			}
		}
	};

	/**
	 * Refreshes the workbench terminal providers from Mountain's
	 * `Terminal.GetProviders` snapshot. Registration is idempotent per key.
	 * Missing services produce explicit ProviderErrors entries rather than
	 * throwing.
	 */
	const RefreshTerminalProviders = async (): Promise<void> => {
		// Under native RPC the stock `MainThreadTerminalService` owns terminal
		// provider registration and the workbench's default-profile resolution;
		// the provider snapshot and `land.default` override are non-native
		// fallback only.
		if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

		// The link provider is registered unconditionally when the service
		// exists: `$provideLinks` with zero Cocoon providers answers `[]`, and
		// link callbacks do not depend on the registration snapshot.
		RegisterTerminalLinkProvider();

		try {
			const Result = await MountainEffect("Terminal.GetProviders", []);

			if (!Result.ok) {
				ReportProviderError(
					"snapshot",

					"Terminal.GetProviders failed; terminal provider registrations were not refreshed",
				);

				return;
			}

			const Snapshot = Result.value;

			if (!Snapshot || typeof Snapshot !== "object") {
				ReportProviderError(
					"snapshot",

					"Terminal.GetProviders returned no provider snapshot",
				);

				return;
			}

			ProviderErrors.delete("snapshot");

			const Profiles = Array.isArray((Snapshot as any).profiles)
				? (Snapshot as any).profiles
				: [];

			const HasProfiles = Array.isArray((Snapshot as any).profiles);

			const Completions = Array.isArray((Snapshot as any).completions)
				? (Snapshot as any).completions
				: [];

			const HasCompletions = Array.isArray((Snapshot as any).completions);

			const QuickFixes = Array.isArray((Snapshot as any).quickFixes)
				? (Snapshot as any).quickFixes
				: [];

			const HasQuickFixes = Array.isArray((Snapshot as any).quickFixes);

			const SeenProfiles = new globalThis.Set<string>();

			const SeenCompletions = new globalThis.Set<string>();

			const SeenQuickFixes = new globalThis.Set<string>();

			for (const Entry of Profiles) {
				if (
					Entry &&
					typeof Entry.providerId === "string" &&
					Entry.providerId.length > 0
				) {
					SeenProfiles.add(`profile:${Entry.providerId}`);

					RegisterTerminalProfileProvider({
						extensionId:
							typeof Entry.extensionId === "string"
								? Entry.extensionId
								: "",

						providerId: Entry.providerId,
					});

					RegisterTerminalProfileEntry({
						extensionId:
							typeof Entry.extensionId === "string"
								? Entry.extensionId
								: "",

						providerId: Entry.providerId,

						title:
							typeof Entry.title === "string"
								? Entry.title
								: undefined,
					});
				}
			}

			const DefaultProfile = (Snapshot as any).defaultProfile;

			if (
				DefaultProfile &&
				typeof DefaultProfile === "object" &&
				typeof DefaultProfile.path === "string" &&
				DefaultProfile.path.length > 0
			) {
				SeenProfiles.add("profile:land.default");

				RegisterDefaultTerminalProfile({
					name:
						typeof DefaultProfile.name === "string"
							? DefaultProfile.name
							: undefined,

					path: DefaultProfile.path,
				});
			}

			for (const Entry of Completions) {
				if (
					Entry &&
					typeof Entry.providerId === "string" &&
					Entry.providerId.length > 0
				) {
					SeenCompletions.add(`completion:${Entry.providerId}`);

					RegisterTerminalCompletionProvider({
						extensionId:
							typeof Entry.extensionId === "string"
								? Entry.extensionId
								: "",

						providerId: Entry.providerId,

						triggerCharacters: Entry.triggerCharacters,
					});
				}
			}

			for (const Entry of QuickFixes) {
				if (
					Entry &&
					typeof Entry.providerId === "string" &&
					Entry.providerId.length > 0
				) {
					SeenQuickFixes.add(`quickFix:${Entry.providerId}`);

					RegisterTerminalQuickFixProvider({
						extensionId:
							typeof Entry.extensionId === "string"
								? Entry.extensionId
								: "",

						providerId: Entry.providerId,
					});
				}
			}

			if (HasProfiles) PruneProviderFamily("profile:", SeenProfiles);

			if (HasCompletions) {
				PruneProviderFamily("completion:", SeenCompletions);
			}

			if (HasQuickFixes) {
				PruneProviderFamily("quickFix:", SeenQuickFixes);
			}
		} catch {
			/* swallow - Mountain may not expose the snapshot yet */
		}
	};

	/** Schedules one coalesced provider refresh after registration churn. */
	const ScheduleTerminalProviderRefresh = (): void => {
		try {
			if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

			if (ProviderRefreshScheduled) return;

			ProviderRefreshScheduled = true;

			queueMicrotask(() => {
				ProviderRefreshScheduled = false;

				void RefreshTerminalProviders();
			});
		} catch {
			/* swallow */
		}
	};

	/** Publishes the provider state machine and refresh hook for diagnostics. */
	try {
		(globalThis as any).__CEL_TERMINAL_PROVIDER_STATE__ = {
			errors: ProviderErrors,

			refresh: RefreshTerminalProviders,

			states: ProviderStates,
		};
	} catch {
		/* swallow */
	}

	/** Resolves Mountain's host terminal id for a workbench instance. */
	const HostIDOfInstance = (Instance: TerminalInstanceLike): number => {
		const InstanceID =
			typeof Instance?.instanceId === "number"
				? Instance.instanceId
				: null;

		if (InstanceID !== null) {
			const HostID = HostIDByInstanceID.get(InstanceID);

			if (typeof HostID === "number") return HostID;
		}

		const ExtHostID = Instance?.shellLaunchConfig?.extHostTerminalId;

		if (typeof ExtHostID === "string") {
			const HostID = HostIDByExtHostTerminalID.get(ExtHostID);

			if (typeof HostID === "number") return HostID;
		}

		// A native terminal the workbench created itself has no ext-host id;
		// `sky://terminal/create` announces Mountain's host terminal id with its
		// OS process id. Matching the instance's `processId` against that map
		// resolves the id Cocoon recorded from `$acceptTerminalOpened` instead
		// of falling back to the workbench instance id Cocoon may not know.
		const ProcessID = Instance?.processId;

		if (typeof ProcessID === "number") {
			const HostID = HostIDByProcessID.get(ProcessID);

			if (typeof HostID === "number") {
				if (InstanceID !== null) {
					HostIDByInstanceID.set(InstanceID, HostID);
				}

				return HostID;
			}
		}

		return InstanceID ?? 0;
	};

	/** Finds the live workbench terminal instance for one numeric terminal id. */
	const FindTerminalInstance = (ID: number): TerminalInstanceLike | null => {
		try {
			const Mapped = HostInstances.get(ID);

			if (Mapped) return Mapped;

			const TerminalSvc = ReadCelService(CelServiceKey.Terminal) as
				TerminalServiceLike | undefined;

			return (
				(Array.isArray(TerminalSvc?.instances)
					? TerminalSvc.instances
					: []
				).find((Instance) => Instance?.instanceId === ID) ?? null
			);
		} catch {
			return null;
		}
	};

	/** Flushes buffered custom-PTY output once `xterm.raw.write` exists; returns whether the buffer drained. */
	const FlushPendingOutput = (ID: number): boolean => {
		const Buffered = PendingOutput.get(ID);

		if (!Buffered || Buffered.length === 0) return true;

		try {
			const Instance = FindTerminalInstance(ID);

			const Raw = Instance?.xterm?.raw;

			const Write = Raw?.write;

			if (!Instance || typeof Write !== "function") return false;

			for (const Chunk of Buffered) {
				try {
					Write.call(Raw, Chunk);
				} catch {
					/* swallow per-chunk write failure */
				}
			}

			PendingOutput.delete(ID);

			PendingOutputRetries.delete(ID);

			return true;
		} catch {
			return false;
		}
	};

	/** Schedules a bounded 50 ms retry until the pending output for `ID` can be written. */
	const SchedulePendingOutputFlush = (ID: number): void => {
		if (!PendingOutput.has(ID)) return;

		const Retries = PendingOutputRetries.get(ID) ?? 0;

		// ~30 s (600 * 50 ms) gives a slow workbench (or a terminal created
		// before its panel is attached) time to expose xterm.raw. The buffer
		// is kept after the budget, so later output or instance wiring can
		// still drain it.
		if (Retries >= 600) return;

		PendingOutputRetries.set(ID, Retries + 1);

		ScheduleTimeout(
			SystemClock,

			() => {
				if (!FlushPendingOutput(ID)) SchedulePendingOutputFlush(ID);
			},

			50,
		);
	};

	/** Buffers one custom-PTY output chunk and flushes as soon as `xterm.raw` accepts it. */
	const QueuePendingOutput = (ID: number, Data: string): void => {
		const Buffered = PendingOutput.get(ID) ?? [];

		Buffered.push(Data);

		PendingOutput.set(ID, Buffered);

		if (!FlushPendingOutput(ID)) SchedulePendingOutputFlush(ID);
	};

	/** Appends pre-create output for `ID`, keeping at most the trailing 64 KB. */
	const AppendEarlyOutput = (ID: number, Data: string): void => {
		const Combined = (EarlyOutput.get(ID) ?? "") + Data;

		EarlyOutput.set(
			ID,

			Combined.length > 65536 ? Combined.slice(-65536) : Combined,
		);
	};

	/** Drops every pending buffer/resolver for one terminal id. */
	const ForgetTerminalState = (ID: number): void => {
		PendingOutput.delete(ID);

		EarlyOutput.delete(ID);

		PendingOutputRetries.delete(ID);

		PendingCWDResolvers.delete(ID);

		PendingInitialCWDResolvers.delete(ID);

		ActiveExecutions.delete(ID);

		PendingShellEnv.delete(ID);

		PendingShellEnvTrusted.delete(ID);

		PendingOSC633.delete(ID);

		ExtensionTerminalIDs.delete(ID);

		ExtensionPTYIDs.delete(ID);

		ShellIntegrationNonces.delete(ID);

		IntegrationActivated.delete(ID);

		InteractedTerminals.delete(ID);

		InflightExecution.delete(ID);

		const Instance = HostInstances.get(ID);

		HostInstances.delete(ID);

		if (Instance && typeof Instance.instanceId === "number") {
			HostIDByInstanceID.delete(Instance.instanceId);
		}

		for (const [ExtHostID, HostID] of [
			...HostIDByExtHostTerminalID.entries(),
		]) {
			if (HostID === ID) {
				HostIDByExtHostTerminalID.delete(ExtHostID);
			}
		}

		for (const [ProcessID, HostID] of [
			...HostIDByProcessID.entries(),
		]) {
			if (HostID === ID) {
				HostIDByProcessID.delete(ProcessID);
			}
		}
	};

	/** Resolves every pending cwd resolver for `ID` with `Value` and drops them. */
	const ResolvePendingCWD = (
		Resolvers: globalThis.Map<number, Array<(Value: string) => void>>,

		ID: number,

		Value: string,
	): void => {
		const Pending = Resolvers.get(ID);

		if (!Pending) return;

		Resolvers.delete(ID);

		for (const Resolve of Pending) {
			try {
				Resolve(Value);
			} catch {
				/* swallow */
			}
		}
	};

	/** Minimal event with the workbench `Event` call shape (`(callback) -> disposable`). */
	const CreateEvent = <T>() => {
		const Listeners = new globalThis.Set<(Value: T) => void>();

		return {
			Event: (Callback: (Value: T) => void) => {
				Listeners.add(Callback);

				return {
					dispose: () => {
						Listeners.delete(Callback);
					},
				};
			},

			Fire: (Value: T) => {
				for (const Listener of [...Listeners]) {
					try {
						Listener(Value);
					} catch {
						/* swallow */
					}
				}
			},
		};
	};

	/**
	 * Builds the `ITerminalChildProcess` used by a custom-PTY extension
	 * terminal. Input/resize are forwarded by the instance listeners (not
	 * here), so `input`/`resize` stay no-ops to avoid a double send.
	 */
	const CreateExtensionChildProcess = (
		HostID: number,
	): TerminalChildProcessLike => {
		const OnProcessData = CreateEvent<string>();

		const OnProcessReady = CreateEvent<{
			pid: number;

			cwd: string;

			windowsPty?: undefined;
		}>();

		const OnStart = CreateEvent<void>();

		const OnInput = CreateEvent<string>();

		const OnBinary = CreateEvent<string>();

		const OnResize = CreateEvent<{ cols: number; rows: number }>();

		const OnAcknowledgeDataEvent = CreateEvent<number>();

		const OnShutdown = CreateEvent<boolean>();

		const OnRequestInitialCWD = CreateEvent<void>();

		const OnRequestCWD = CreateEvent<void>();

		const OnDidChangeProperty = CreateEvent<unknown>();

		const OnProcessExit = CreateEvent<number | undefined>();

		const PushResolver = (
			Resolvers: globalThis.Map<number, Array<(Value: string) => void>>,

			Resolve: (Value: string) => void,
		): void => {
			const Pending = Resolvers.get(HostID) ?? [];

			Pending.push(Resolve);

			Resolvers.set(HostID, Pending);
		};

		return {
			acknowledgeDataEvent: (CharCount: number) => {
				if (typeof CharCount === "number" && CharCount > 0) {
					CocoonNotify("$acceptProcessAckDataEvent", {
						charCount: CharCount,
						id: HostID,
					});
				}
			},

			clearBuffer: () => {},

			getCwd: () =>
				new Promise<string>((Resolve) => {
					PushResolver(PendingCWDResolvers, Resolve);

					OnRequestCWD.Fire(undefined);

					CocoonNotify("$acceptProcessRequestCwd", {
						id: HostID,
					});
				}),

			getInitialCwd: () =>
				new Promise<string>((Resolve) => {
					PushResolver(PendingInitialCWDResolvers, Resolve);

					OnRequestInitialCWD.Fire(undefined);

					CocoonNotify("$acceptProcessRequestInitialCwd", {
						id: HostID,
					});
				}),

			id: 0,

			// Every write reaches the child process (`write`, `sendText`,
			// `runCommand`, the pre-launch queue), so this is the one input
			// path to Cocoon; the instance listener skips bridge-created
			// instances to avoid a double send.
			input: (Data: string) => {
				OnInput.Fire(Data);

				CocoonNotify("$acceptProcessInput", {
					data: Data,
					id: HostID,
				});
			},

			onAcknowledgeDataEvent: OnAcknowledgeDataEvent.Event,

			onBinary: OnBinary.Event,

			onDidChangeProperty: OnDidChangeProperty.Event,

			onInput: OnInput.Event,

			onProcessData: OnProcessData.Event,

			onProcessExit: OnProcessExit.Event,

			onProcessReady: OnProcessReady.Event,

			onRequestCwd: OnRequestCWD.Event,

			onRequestInitialCwd: OnRequestInitialCWD.Event,

			onResize: OnResize.Event,

			onShutdown: OnShutdown.Event,

			onStart: OnStart.Event,

			processBinary: async (Data: string) => {
				OnBinary.Fire(Data);
			},

			refreshProperty: async () => {
				throw new Error(
					"refreshProperty not implemented on extension host",
				);
			},

			// Forwarded by the instance's `onDimensionsChanged` listener.
			resize: (Cols: number, Rows: number) => {
				OnResize.Fire({ cols: Cols, rows: Rows });
			},

			sendSignal: () => {},

			setUnicodeVersion: async () => {},

			shouldPersist: false,

			shutdown: (Immediate: boolean) => {
				OnShutdown.Fire(Immediate);

				// A terminal that already exited (Mountain sent the closed
				// notification first) must not send a second shutdown.
				if (ClosingTerminals.has(HostID)) return;

				CocoonNotify("$acceptProcessShutdown", {
					id: HostID,
					immediate: Immediate,
				});
			},

			start: async () => {
				OnStart.Fire(undefined);

				// The ext host's Pseudoterminal.open already ran from Mountain's
				// `$startExtensionTerminal`; report readiness so the workbench
				// process manager leaves the Launching state.
				ScheduleTimeout(
					SystemClock,

					() => {
						OnProcessReady.Fire({
							cwd: "",
							pid: 0,
							windowsPty: undefined,
						});
					},

					0,
				);

				return undefined;
			},

			updateProperty: async () => {},
		};
	};

	/**
	 * Creates the workbench terminal instance for one extension terminal
	 * announced by `cel:terminal:create`. The workbench `MainThreadTerminalService`
	 * is an ext-host shim with dead RPC, so the bridge is the consumer that
	 * instantiates the terminal UI.
	 */
	const CreateExtensionTerminalInstance = (
		HostID: number,

		ExtHostTerminalID: string | undefined,

		Name: string | undefined,

		IsExtensionPTY: boolean,
	): void => {
		if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

		try {
			const TerminalSvc = ReadCelService(CelServiceKey.Terminal) as
				TerminalServiceLike | undefined;

			if (!TerminalSvc) {
				// Services may not be exposed yet; retry once the workbench
				// accessor announces them.
				OnServicesReady(() => {
					CreateExtensionTerminalInstance(
						HostID,

						ExtHostTerminalID,

						Name,

						IsExtensionPTY,
					);
				});

				return;
			}

			const CreateTerminal = TerminalSvc.createTerminal;

			if (typeof CreateTerminal !== "function") return;

			const Existing = (
				Array.isArray(TerminalSvc.instances)
					? TerminalSvc.instances
					: []
			).find(
				(Instance) =>
					typeof ExtHostTerminalID === "string" &&
					Instance?.shellLaunchConfig?.extHostTerminalId ===
						ExtHostTerminalID,
			);

			if (Existing) {
				HostInstances.set(HostID, Existing);

				if (typeof Existing.instanceId === "number") {
					HostIDByInstanceID.set(Existing.instanceId, HostID);
				}

				FlushPendingOutput(HostID);

				return;
			}

			const Config: Record<string, unknown> = {
				extHostTerminalId: ExtHostTerminalID,

				isExtensionOwnedTerminal: true,

				name: Name,
			};

			if (IsExtensionPTY) {
				Config["isExtensionCustomPtyTerminal"] = true;

				Config["customPtyImplementation"] = () =>
					CreateExtensionChildProcess(HostID);
			}

			Promise.resolve(
				CreateTerminal.call(TerminalSvc, { config: Config }),
			)
				.then((Instance) => {
					if (!Instance) return;

					// The terminal exited while the instance was being created.
					if (!ExtensionTerminalIDs.has(HostID)) {
						Instance.dispose?.();

						return;
					}

					HostInstances.set(HostID, Instance);

					BridgeCreatedInstances.add(Instance);

					if (typeof Instance.instanceId === "number") {
						HostIDByInstanceID.set(Instance.instanceId, HostID);
					}

					FlushPendingOutput(HostID);
				})
				.catch(() => {
					/* swallow - the DOM relay below still carries the create */
				});
		} catch {
			/* swallow - never break the terminal bridge */
		}
	};

	await Register(SkyEvent.TerminalResize, (Raw: unknown) => {
		const { id, cols, rows } = Raw as {
			id: string;

			cols?: number;

			rows?: number;
		};

		TerminalDispatch("cel:terminal:resize")({ cols, id, rows });
	});

	await Register(SkyEvent.TerminalCreate, (Raw: unknown) => {
		const {
			extHostTerminalId,
			id,
			isExtensionTerminal,
			name,
			pid,
			shellIntegrationNonce,
		} = Raw as {
			id: string;

			extHostTerminalId?: string;

			isExtensionTerminal?: boolean;

			name?: string;

			pid?: number;

			shellIntegrationNonce?: string;
		};

		const NumericID = Number(id);

		if (
			typeof shellIntegrationNonce === "string" &&
			shellIntegrationNonce.length > 0 &&
			Number.isFinite(NumericID)
		) {
			ShellIntegrationNonces.set(NumericID, shellIntegrationNonce);
		}

		if (
			typeof extHostTerminalId === "string" &&
			extHostTerminalId.length > 0 &&
			Number.isFinite(NumericID)
		) {
			HostIDByExtHostTerminalID.set(extHostTerminalId, NumericID);
		}

		if (
			typeof pid === "number" &&
			Number.isFinite(pid) &&
			pid > 0 &&
			Number.isFinite(NumericID)
		) {
			HostIDByProcessID.set(pid, NumericID);
		}

		if (
			Number.isFinite(NumericID) &&
			(isExtensionTerminal === true ||
				typeof extHostTerminalId === "string")
		) {
			ExtensionTerminalIDs.add(NumericID);

			if (isExtensionTerminal === true) {
				ExtensionPTYIDs.add(NumericID);

				const Early = EarlyOutput.get(NumericID);

				EarlyOutput.delete(NumericID);

				if (typeof Early === "string" && Early.length > 0) {
					QueuePendingOutput(NumericID, Early);
				}
			}

			CreateExtensionTerminalInstance(
				NumericID,

				typeof extHostTerminalId === "string"
					? extHostTerminalId
					: undefined,

				typeof name === "string" ? name : undefined,

				isExtensionTerminal === true,
			);
		}

		TerminalDispatch("cel:terminal:create")({
			extHostTerminalId,
			id,
			isExtensionTerminal,
			name,
			pid,
			shellIntegrationNonce,
		});

		ScheduleTerminalProviderRefresh();
	});

	// OSC 633 relay: parse shell integration sequences from terminal data
	// and forward to Mountain → Cocoon so extensions can read
	// `terminal.shellIntegration.cwd` and detect integration activation.
	//
	//   OSC 633 ; A  = prompt start (integration active signal)
	//   OSC 633 ; C  = command output begins (execution started)
	//   OSC 633 ; D[;<exitCode>] = command finished
	//   OSC 633 ; E ; <commandLine>[;<nonce>] = explicit command-line capture
	//   OSC 633 ; P ; Cwd=<path>[;<nonce>] = current working directory update
	/** Match OSC 633 `P` with `Cwd=`/`cwd=`; group 1 is the path, group 2 the optional nonce. */
	const OSCCWDPattern =
		/\x1b\]633;P;(?:Cwd|cwd)=([^;\x07\x1b]*)(?:;([^\x07\x1b]*))?\x07/g;

	/** Match OSC 633 `D` with an optional exit code; group 1 is the code when present. */
	const OSCEndPattern = /\x1b\]633;D(?:;(-?\d+))?\x07/g;

	/** Match OSC 633 `E` with the command line; group 1 is the escaped command, group 2 the optional nonce. */
	const OSCCmdLinePattern =
		/\x1b\]633;E;([^;\x07\x1b]*)(?:;([^\x07\x1b]*))?\x07/g;

	/** Match OSC 633 `EnvJson`/`EnvJSON`; group 1 is the escaped JSON object, group 2 the nonce. */
	const OSCEnvJSONPattern =
		/\x1b\]633;Env(?:JSON|Json);([^\x07\x1b]*);([^\x07\x1b]*)\x07/g;

	/** Match one OSC 633 `EnvSingleEntry`; groups 1/2 are key/value, group 3 the nonce. */
	const OSCEnvEntryPattern =
		/\x1b\]633;EnvSingleEntry;([^;\x07\x1b]*);([^;\x07\x1b]*);([^\x07\x1b]*)\x07/g;

	/** Match OSC 633 `EnvSingleStart`; group 1 is the clear flag, group 2 the nonce. */
	const OSCEnvStartPattern =
		/\x1b\]633;EnvSingleStart;([^;\x07\x1b]*);([^\x07\x1b]*)\x07/g;

	/** Match OSC 633 `EnvSingleEnd`; group 1 is the nonce. */
	const OSCEnvEndPattern = /\x1b\]633;EnvSingleEnd;([^\x07\x1b]*)\x07/;

	/** Returns the nonce Mountain injected for terminal `ID`, when known. */
	const NonceOf = (ID: number): string =>
		ShellIntegrationNonces.get(ID) ?? "";

	/** Whether `Nonce` matches the shell-integration nonce for terminal `ID`. */
	const IsTrustedNonce = (ID: number, Nonce: string | undefined): boolean => {
		const Expected = NonceOf(ID);

		return (
			Expected.length > 0 &&
			typeof Nonce === "string" &&
			Nonce === Expected
		);
	};

	// Terminals for which we have already notified integration activation.
	/** Terminal ids that have already reported shell-integration activation. */
	const IntegrationActivated = new globalThis.Set<number>();

	// Per-terminal in-flight execution snapshot. Holds the most recent
	// command-line + cwd seen via OSC 633 ; E / ; P so the eventual
	// OSC 633 ; D can carry full TerminalShellExecution context.
	/** Most recent command line and cwd per terminal, until the next `D` event. */
	const InflightExecution = new globalThis.Map<
		number,
		{ commandLine: string; cwd: string }
	>();

	// Terminals for which `interactedWith=true` has been notified. Stock
	// VS Code flips `ITerminalInstance.interactedWith` on OSC 633 ; B
	// (command-input-begins) - the shell tells us the user is typing the
	// next command. We notify Mountain once per terminal and never reset
	// (matches VS Code's "interaction is sticky" semantics).
	/** Terminal ids that have already reported `interactedWith=true`. */
	const InteractedTerminals = new globalThis.Set<number>();

	/** Trailing unterminated OSC 633 sequence per terminal, carried to the next chunk. */
	const PendingOSC633 = new globalThis.Map<number, string>();

	/** The largest OSC 633 tail carried across chunks. */
	const MaxOSC633Tail = 8192;

	/**
	 * Prepends a pending unterminated OSC 633 sequence and holds a new
	 * trailing partial sequence for the next chunk; returns the parseable part.
	 */
	const MergeOSC633 = (ID: number, Data: string): string => {
		const Combined = (PendingOSC633.get(ID) ?? "") + Data;

		const Start = Combined.lastIndexOf("\x1b]");

		if (Start >= 0 && Combined.indexOf("\x07", Start) === -1) {
			const Tail = Combined.slice(Start);

			if (Tail.length <= MaxOSC633Tail) {
				PendingOSC633.set(ID, Tail);

				return Combined.slice(0, Start);
			}

			PendingOSC633.delete(ID);

			return Combined;
		}

		PendingOSC633.delete(ID);

		return Combined;
	};

	/** Decodes OSC 633 `\xNN` hex escapes and `\\` backslash escapes. */
	const UnescapeOSC633 = (Text: string): string => {
		try {
			return Text.replace(
				/\\(\\|x([0-9a-fA-F]{2}))/g,

				(_Whole: string, Kind: string, Hex: string | undefined) =>
					Hex ? String.fromCharCode(Number.parseInt(Hex, 16)) : Kind,
			);
		} catch {
			return Text;
		}
	};

	/** Parse OSC 633 sequences in one terminal data chunk and report them to Mountain; never throws. */
	const NotifyShellOSC = (ID: number, Data: string): void => {
		try {
			// OSC 633 ; A = prompt start → shell integration is active.
			if (
				!IntegrationActivated.has(ID) &&
				Data.includes("\x1b]633;A\x07")
			) {
				IntegrationActivated.add(ID);

				void InvokeMountainWithRetry(
					"localPty:setShellIntegrationActive",

					[ID],
				);
			}

			// OSC 633 ; P ; Cwd=<path>[;<nonce>] = CWD update.
			OSCCWDPattern.lastIndex = 0;

			let Match: RegExpExecArray | null;

			while ((Match = OSCCWDPattern.exec(Data)) !== null) {
				const CWD = UnescapeOSC633(Match[1] ?? "");

				if (!CWD) continue;

				// Stash for the next D-event so it carries the cwd
				// at the time of execution.
				const Inflight = InflightExecution.get(ID) ?? {
					commandLine: "",

					cwd: "",
				};

				Inflight.cwd = CWD;

				InflightExecution.set(ID, Inflight);

				void InvokeMountainWithRetry("localPty:setCwd", [ID, CWD]);
			}

			// OSC 633 ; E ; <commandLine> = the shell tells us exactly
			// which command is about to execute (zsh / bash with the
			// VS Code shell integration script send this right before
			// the C marker). Stash for the start/end events.
			OSCCmdLinePattern.lastIndex = 0;

			while ((Match = OSCCmdLinePattern.exec(Data)) !== null) {
				const CommandLine = UnescapeOSC633(Match[1] ?? "");

				const Inflight = InflightExecution.get(ID) ?? {
					commandLine: "",

					cwd: "",
				};

				Inflight.commandLine = CommandLine;

				InflightExecution.set(ID, Inflight);
			}

			// OSC 633 ; B = command-input-begins. Stock VS Code marks the
			// `ITerminalInstance.interactedWith` flag here - the shell tells
			// us the user is now typing the next command. Notify Mountain
			// once per terminal so `vscode.window.onDidChangeTerminalState`
			// subscribers see `state.isInteractedWith` flip from false to
			// true. Sticky: never re-notify or reset.
			if (
				!InteractedTerminals.has(ID) &&
				Data.includes("\x1b]633;B\x07")
			) {
				InteractedTerminals.add(ID);

				void InvokeMountainWithRetry("localPty:setInteracted", [
					{ id: ID, interactedWith: true },
				]);
			}

			// OSC 633 ; C = command output begins. Fire
			// `terminalShellExecutionStart` so
			// `vscode.window.onDidStartTerminalShellExecution`
			// subscribers see the execution with whatever
			// commandLine/cwd we've captured (often present from
			// OSC 633 ; E which precedes C on integration-aware shells).
			if (Data.includes("\x1b]633;C\x07")) {
				ActiveExecutions.add(ID);

				const Inflight = InflightExecution.get(ID) ?? {
					commandLine: "",

					cwd: "",
				};

				void InvokeMountainWithRetry("localPty:shellExecutionStart", [
					{
						commandLine: Inflight.commandLine,
						cwd: Inflight.cwd,
						id: ID,
					},
				]);
			}

			// OSC 633 ; D[;<exitCode>] = command finished. Fire
			// `terminalShellExecutionEnd` carrying the captured
			// commandLine + cwd + exit code (negative when unknown).
			OSCEndPattern.lastIndex = 0;

			while ((Match = OSCEndPattern.exec(Data)) !== null) {
				const ExitCode =
					Match[1] !== undefined ? Number.parseInt(Match[1], 10) : -1;

				ActiveExecutions.delete(ID);

				const Inflight = InflightExecution.get(ID) ?? {
					commandLine: "",

					cwd: "",
				};

				void InvokeMountainWithRetry("localPty:shellExecutionEnd", [
					{
						commandLine: Inflight.commandLine,
						cwd: Inflight.cwd,
						exitCode: Number.isFinite(ExitCode) ? ExitCode : -1,
						id: ID,
					},
				]);

				// Reset the in-flight snapshot - the next command will
				// re-populate via OSC 633 ; E or arrive directly at C.
				InflightExecution.set(ID, {
					commandLine: "",
					cwd: Inflight.cwd,
				});
			}

			// OSC 633 ; EnvJSON ; <escaped json> ; <nonce> = full environment
			// snapshot (PowerShell). Forwarded to Cocoon as `$shellEnvChange`.
			OSCEnvJSONPattern.lastIndex = 0;

			while ((Match = OSCEnvJSONPattern.exec(Data)) !== null) {
				try {
					const Parsed = JSON.parse(UnescapeOSC633(Match[1] ?? ""));

					if (
						Parsed &&
						typeof Parsed === "object" &&
						!Array.isArray(Parsed)
					) {
						const Keys = Object.keys(Parsed);

						const Values = Keys.map((Key) =>
							String(
								(Parsed as Record<string, unknown>)[Key] ?? "",
							),
						);

						if (Keys.length > 0) {
							CocoonNotify("$shellEnvChange", {
								id: ID,
								isTrusted: IsTrustedNonce(ID, Match[2]),
								shellEnvKeys: Keys,
								shellEnvValues: Values,
							});
						}
					}
				} catch {
					/* ignore malformed EnvJSON */
				}
			}

			// OSC 633 ; EnvSingleStart ; <clear> ; <nonce>.
			OSCEnvStartPattern.lastIndex = 0;

			while ((Match = OSCEnvStartPattern.exec(Data)) !== null) {
				if ((Match[1] ?? "0") !== "0") PendingShellEnv.delete(ID);

				PendingShellEnvTrusted.set(
					ID,

					IsTrustedNonce(ID, Match[2]),
				);
			}

			// OSC 633 ; EnvSingleEntry ; <key> ; <value> ; <nonce>.
			OSCEnvEntryPattern.lastIndex = 0;

			while ((Match = OSCEnvEntryPattern.exec(Data)) !== null) {
				const Pending =
					PendingShellEnv.get(ID) ??
					new globalThis.Map<string, string>();

				Pending.set(
					UnescapeOSC633(Match[1] ?? ""),

					UnescapeOSC633(Match[2] ?? ""),
				);

				PendingShellEnv.set(ID, Pending);

				PendingShellEnvTrusted.set(
					ID,

					(PendingShellEnvTrusted.get(ID) ?? true) &&
						IsTrustedNonce(ID, Match[3]),
				);
			}

			// OSC 633 ; EnvSingleEnd ; <nonce> = flush the accumulated env.
			const EndMatch = OSCEnvEndPattern.exec(Data);

			if (EndMatch) {
				const Pending = PendingShellEnv.get(ID);

				PendingShellEnv.delete(ID);

				const BatchTrusted = PendingShellEnvTrusted.get(ID) ?? true;

				PendingShellEnvTrusted.delete(ID);

				if (Pending && Pending.size > 0) {
					const Keys = [...Pending.keys()];

					const Values = Keys.map((Key) => Pending.get(Key) ?? "");

					CocoonNotify("$shellEnvChange", {
						id: ID,
						isTrusted:
							IsTrustedNonce(ID, EndMatch[1]) && BatchTrusted,
						shellEnvKeys: Keys,
						shellEnvValues: Values,
					});
				}
			}
		} catch {
			/* swallow - never break terminal data rendering */
		}
	};

	await Register(SkyEvent.TerminalData, (Raw: unknown) => {
		const { id, data } = Raw as { id: number; data?: string };

		if (SkyTerminalAdapter.NativeExtensionHostOwns()) {
			// Keep the DOM diagnostic relay; the stock terminal owns output
			// painting and shell-integration reverse callbacks.
			TerminalDispatch("cel:terminal:data")({ data, id });

			return;
		}

		const NumericID = Number(id);

		if (
			typeof data === "string" &&
			(data.includes("\x1b]633;") || PendingOSC633.has(NumericID))
		) {
			const Combined = MergeOSC633(NumericID, data);

			if (Combined.includes("\x1b]633;")) {
				NotifyShellOSC(NumericID, Combined);
			}
		}

		// Shell execution output (OSC 633 C..D) feeds
		// `TerminalShellExecution.read()` through `$shellExecutionData`.
		if (
			typeof data === "string" &&
			Number.isFinite(NumericID) &&
			ActiveExecutions.has(NumericID)
		) {
			CocoonNotify("$shellExecutionData", { data, id: NumericID });
		}

		// A custom-PTY extension terminal is not in `LocalTerminalBackend._ptys`,
		// so the localPty channel event cannot paint it; write the bytes to the
		// instance's xterm directly, buffering until `xterm.raw` exists.
		try {
			const Instance = FindTerminalInstance(NumericID);

			if (
				(Instance !== null
					? Instance.shellLaunchConfig?.customPtyImplementation !==
						undefined
					: ExtensionPTYIDs.has(NumericID)) &&
				typeof data === "string"
			) {
				const Raw = Instance?.xterm?.raw;

				// Preserve chunk order: if older output is still buffered, queue
				// this chunk behind it and let the flush write both in order.
				if (
					typeof Raw?.write === "function" &&
					!PendingOutput.has(NumericID)
				) {
					Raw.write(data);
				} else {
					QueuePendingOutput(NumericID, data);
				}
			} else if (Instance === null && typeof data === "string") {
				// The terminal may be an extension PTY whose
				// `sky://terminal/create` has not reached Sky yet; keep a
				// bounded copy until the create announces it.
				AppendEarlyOutput(NumericID, data);
			} else if (Instance !== null) {
				EarlyOutput.delete(NumericID);
			}
		} catch {
			/* swallow */
		}

		TerminalDispatch("cel:terminal:data")({ data, id });
	});

	await Register(SkyEvent.TerminalExit, (Raw: unknown) => {
		const { id } = Raw as { id: number };

		const NumericID = Number(id);

		const Instance = Number.isFinite(NumericID)
			? FindTerminalInstance(NumericID)
			: null;

		if (Number.isFinite(NumericID)) {
			ForgetTerminalState(NumericID);
		}

		try {
			// Under native RPC the stock `MainThreadTerminalService` owns the
			// workbench terminal instance lifecycle; Sky keeps the DOM relay
			// and its local bookkeeping but must not dispose the same instance
			// a second time.
			if (
				!SkyTerminalAdapter.NativeExtensionHostOwns() &&
				Instance?.shellLaunchConfig?.customPtyImplementation
			) {
				ClosingTerminals.add(NumericID);

				try {
					Instance.dispose?.();
				} finally {
					ClosingTerminals.delete(NumericID);
				}
			}
		} catch {
			/* swallow */
		}

		TerminalDispatch("cel:terminal:exit")({ id });
	});

	// Process properties for extension terminals (`$sendProcessProperty`):
	// resolve pending cwd requests and apply title changes to the instance.
	await Register(SkyEvent.TerminalPropertyChanged, (Raw: unknown) => {
		try {
			const { id, property } = Raw as {
				id?: number;

				property?: { type?: string; value?: unknown };
			};

			const NumericID = Number(id);

			if (!Number.isFinite(NumericID) || !property) return;

			if (property.type === "cwd") {
				ResolvePendingCWD(
					PendingCWDResolvers,

					NumericID,

					typeof property.value === "string" ? property.value : "",
				);
			} else if (property.type === "initialCwd") {
				ResolvePendingCWD(
					PendingInitialCWDResolvers,

					NumericID,

					typeof property.value === "string" ? property.value : "",
				);
			} else if (
				property.type === "title" &&
				typeof property.value === "string" &&
				!SkyTerminalAdapter.NativeExtensionHostOwns()
			) {
				FindTerminalInstance(NumericID)?.rename?.(property.value);
			}
		} catch {
			/* swallow */
		}

		Relay("cel:terminal:property-changed", Raw);
	});

	// Hook ITerminalService.onDidChangeActiveInstance so the Cocoon
	// extension host's `vscode.window.activeTerminal` stays accurate when
	// the user switches between terminal tabs in the UI.
	/** Subscribe to active-terminal changes so `localPty:setActive` follows tab switches; swallows every error. */
	const WireActiveTerminalTracking = (): void => {
		// Stock `MainThreadTerminalService` owns `$acceptActiveTerminalChanged`
		// on the native path; Sky's `localPty:setActive` relay is fallback only.
		if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

		try {
			const TerminalSvc = ReadCelService(CelServiceKey.Terminal);

			if (!TerminalSvc?.onDidChangeActiveInstance) {
				return;
			}

			TerminalSvc.onDidChangeActiveInstance((Instance) => {
				try {
					void InvokeMountainWithRetry("localPty:setActive", [
						typeof Instance?.instanceId === "number"
							? (HostIDByInstanceID.get(Instance.instanceId) ??
								Instance.instanceId)
							: (null satisfies number | null),
					]);
				} catch {
					/* swallow - never let tracking break the terminal */
				}

				void RefreshTerminalProviders();
			});
		} catch {
			/* swallow - ITerminalService may not be populated yet */
		}
	};

	// Forward extension-PTY input/resize/selection to Cocoon for workbench
	// terminal instances. Instances backed by `localPty` already reach the
	// provider through Mountain's `localPty:*` channel, so input/resize are
	// only sent here when the instance uses a `customPtyImplementation`.
	/** Subscribe to terminal instance events for extension-PTY forwarding; swallows every error. */
	const WireTerminalInstanceTracking = (): void => {
		// Stock `MainThreadTerminalService` forwards instance input, dimensions,
		// title, shell type and selection on the native path; Sky's reverse
		// notifications here are fallback only.
		if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

		try {
			const TerminalSvc = ReadCelService(CelServiceKey.Terminal) as
				TerminalServiceLike | undefined;

			if (!TerminalSvc) return;

			const Wired = new globalThis.WeakSet<object>();

			const IsExtensionInstance = (
				Instance: TerminalInstanceLike,
			): boolean =>
				Instance.shellLaunchConfig?.isExtensionCustomPtyTerminal ===
					true ||
				typeof Instance.shellLaunchConfig?.extHostTerminalId ===
					"string";

			const WireInstance = (Instance: TerminalInstanceLike): void => {
				try {
					if (!Instance || typeof Instance !== "object") return;

					if (Wired.has(Instance)) return;

					Wired.add(Instance);

					// Resolve the host id at event time: the workbench may fire
					// `onDidChangeInstances` before the bridge has mapped the
					// instance's workbench id to Mountain's host terminal id.
					const ID = (): number => HostIDOfInstance(Instance);

					const InitialID = ID();

					if (!Number.isFinite(InitialID) || InitialID <= 0) return;

					FlushPendingOutput(InitialID);

					const IsExtension = (): boolean =>
						ExtensionTerminalIDs.has(ID()) ||
						IsExtensionInstance(Instance);

					const UsesCustomPTY = (): boolean =>
						Instance.shellLaunchConfig?.customPtyImplementation !==
						undefined;

					Instance.onDidInputData?.((Data: string) => {
						try {
							if (
								IsExtension() &&
								UsesCustomPTY() &&
								!BridgeCreatedInstances.has(Instance)
							) {
								CocoonNotify("$acceptProcessInput", {
									data:
										typeof Data === "string"
											? Data
											: String(Data ?? ""),
									id: ID(),
								});
							}
						} catch {
							/* swallow */
						}
					});

					Instance.onDimensionsChanged?.(() => {
						try {
							const Cols =
								typeof Instance.cols === "number"
									? Instance.cols
									: 0;

							const Rows =
								typeof Instance.rows === "number"
									? Instance.rows
									: 0;

							if (Cols <= 0 || Rows <= 0) return;

							CocoonNotify("$acceptTerminalDimensions", {
								cols: Cols,
								id: ID(),
								rows: Rows,
							});

							if (IsExtension() && UsesCustomPTY()) {
								CocoonNotify("$acceptProcessResize", {
									cols: Cols,
									id: ID(),
									rows: Rows,
								});
							}
						} catch {
							/* swallow */
						}
					});

					Instance.onMaximumDimensionsChanged?.(() => {
						try {
							const Cols =
								typeof Instance.maxCols === "number"
									? Instance.maxCols
									: 0;

							const Rows =
								typeof Instance.maxRows === "number"
									? Instance.maxRows
									: 0;

							if (Cols <= 0 || Rows <= 0) return;

							CocoonNotify(
								"$acceptTerminalMaximumDimensions",

								{ cols: Cols, id: ID(), rows: Rows },
							);
						} catch {
							/* swallow */
						}
					});

					Instance.onTitleChanged?.(() => {
						try {
							if (
								IsExtension() &&
								typeof Instance.title === "string"
							) {
								CocoonNotify(
									"$acceptTerminalTitleChange",

									{ id: ID(), name: Instance.title },
								);
							}
						} catch {
							/* swallow */
						}
					});

					Instance.onDidChangeShellType?.(() => {
						try {
							if (
								IsExtension() &&
								typeof Instance.shellType === "string"
							) {
								CocoonNotify(
									"$acceptTerminalShellType",

									{
										id: ID(),
										shellType: Instance.shellType,
									},
								);
							}
						} catch {
							/* swallow */
						}
					});
				} catch {
					/* swallow */
				}
			};

			const WireAll = (): void => {
				try {
					for (const Instance of Array.isArray(TerminalSvc.instances)
						? TerminalSvc.instances
						: []) {
						WireInstance(Instance);
					}

					for (const HostID of [...HostInstances.keys()]) {
						FlushPendingOutput(HostID);
					}

					void RefreshTerminalProviders();
				} catch {
					/* swallow */
				}
			};

			TerminalSvc.onDidChangeInstances?.(() => WireAll());

			TerminalSvc.onAnyInstanceSelectionChange?.((Instance) => {
				try {
					const ID =
						typeof Instance?.instanceId === "number"
							? (HostIDByInstanceID.get(Instance.instanceId) ??
								Instance.instanceId)
							: null;

					if (ID === null) return;

					CocoonNotify("$acceptTerminalSelection", {
						id: ID,
						selection:
							typeof Instance.selection === "string"
								? Instance.selection
								: undefined,
					});
				} catch {
					/* swallow */
				}
			});

			WireAll();
		} catch {
			/* swallow - ITerminalService may not be populated yet */
		}
	};

	/** Wire both active-terminal and extension-instance tracking. */
	const WireTerminalTracking = (): void => {
		WireActiveTerminalTracking();

		WireTerminalInstanceTracking();

		void RefreshTerminalProviders();

		ScheduleTerminalProviderRefresh();

		try {
			ReadCelService(
				CelServiceKey.TerminalProfile,
			)?.onDidChangeAvailableProfiles?.(() => {
				ScheduleTerminalProviderRefresh();
			});
		} catch {
			/* swallow - ITerminalProfileService may not expose the event */
		}
	};

	if (ReadCelService(CelServiceKey.Terminal)) {
		WireTerminalTracking();
	} else {
		OnServicesReady(() => WireTerminalTracking());
	}

	await Register(
		SkyEvent.WorkSpacesChanged,

		(Raw: unknown) => {
			const { added, removed, folders } = Raw as {
				added?: unknown;

				removed?: unknown;

				folders?: unknown;
			};

			Relay("cel:workspaces:changed", { added, folders, removed });
		},
	);
};
