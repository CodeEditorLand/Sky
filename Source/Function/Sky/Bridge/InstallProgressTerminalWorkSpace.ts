/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace.ts: thin router over the progress, terminal and workspace channel handler leaves.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace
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
 * - Implementation lives under `InstallProgressTerminalWorkSpace/`: the installer entry and per-install runtime factory in `Function/`, progress handlers in `Function/Progress/`, terminal command/channel/instance/output/child-process/tracking leaves in `Function/Terminal/`, provider state/link/completion/quick-fix/profile/refresh leaves in `Function/Provider/`, OSC 633 parsing in `Function/ShellIntegration/`, workspace relay in `Function/WorkSpace/`, reverse-bridge primitives in `Function/Bridge/`, shared types in `Type/`, and OSC 633 regex patterns and constants in `Value/`.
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

export { default } from "./InstallProgressTerminalWorkSpace/Function/InstallProgressTerminalWorkSpace.js";
