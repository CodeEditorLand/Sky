/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Type/ProgressTerminalWorkSpaceRuntime.ts: per-install runtime state and dependency ports shared by the progress, terminal and workspace leaves.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Type/ProgressTerminalWorkSpaceRuntime
 */

import type CancellableProgressEntry from "./CancellableProgressEntry.js";

import type InstallProgressTerminalWorkSpaceDependencies from "./InstallProgressTerminalWorkSpaceDependencies.js";

import type ShellExecutionSnapshot from "./ShellExecutionSnapshot.js";

import type TerminalInstanceLike from "./TerminalInstanceLike.js";

import type TerminalProviderState from "./TerminalProviderState.js";

/** Per-install runtime state and dependency ports shared by the progress, terminal and workspace leaves. */
export default interface ProgressTerminalWorkSpaceRuntime {
	/** Installer dependencies supplied by the Sky bridge installer. */
	Dependencies: InstallProgressTerminalWorkSpaceDependencies;

	/** Tracked cancellable progress entries keyed by progress id. */
	CancellableProgress: Map<string, CancellableProgressEntry>;

	/** Terminal ids announced as extension-owned by `TerminalCreate`. */
	ExtensionTerminalIDs: Set<number>;

	/** Shell-integration nonce announced by `TerminalCreate`, keyed by host terminal id. */
	ShellIntegrationNonces: Map<number, string>;

	/** Terminal ids announced as extension-PTY (custom pseudoterminal) terminals. */
	ExtensionPTYIDs: Set<number>;

	/** Extension terminal ids whose workbench instance is being disposed after exit. */
	ClosingTerminals: Set<number>;

	/** Workbench instances the bridge created itself (input is forwarded by the child process). */
	BridgeCreatedInstances: WeakSet<object>;

	/** Workbench instances created for extension terminals, keyed by host terminal id. */
	HostInstances: Map<number, TerminalInstanceLike>;

	/** Mountain host terminal id for a workbench instance id. */
	HostIDByInstanceID: Map<number, number>;

	/** Mountain host terminal id for an OS process id announced on `TerminalCreate`. */
	HostIDByProcessID: Map<number, number>;

	/** Mountain host terminal id for an extension host terminal id. */
	HostIDByExtHostTerminalID: Map<string, number>;

	/** Custom-PTY output buffered until the instance's `xterm.raw` exists. */
	PendingOutput: Map<number, string[]>;

	/** Output that arrived before `sky://terminal/create` announced the terminal (bounded per id). */
	EarlyOutput: Map<number, string>;

	/** Bounded retry counter for the pending-output flush loop, keyed by host id. */
	PendingOutputRetries: Map<number, number>;

	/** Pending cwd resolvers from the custom-PTY child process, keyed by host id. */
	PendingCWDResolvers: Map<number, Array<(Value: string) => void>>;

	/** Pending initial-cwd resolvers from the custom-PTY child process. */
	PendingInitialCWDResolvers: Map<number, Array<(Value: string) => void>>;

	/** Whether every EnvSingle entry of the current batch matched the terminal nonce. */
	PendingShellEnvTrusted: Map<number, boolean>;

	/** Terminals with a shell execution in flight (between OSC 633 `C` and `D`). */
	ActiveExecutions: Set<number>;

	/** Per-terminal env map accumulated from OSC 633 `EnvSingleEntry` sequences. */
	PendingShellEnv: Map<number, Map<string, string>>;

	/** Per-provider callback state keyed by `link`, `completion:<id>`, `quickFix:<id>` or `profile:<id>`. The transition sequence is ProviderRegistered -> Requested -> Reply -> Activated (completion and quick-fix callbacks end at Reply because they have no activation step). */
	ProviderStates: Map<string, TerminalProviderState>;

	/** Disposables for the providers registered into the workbench services. */
	ProviderDisposables: Map<string, { dispose?: () => void }>;

	/** Disposables for contributed-profile entries created from the snapshot. */
	ProfileEntries: Map<string, { dispose?: () => void }>;

	/** Explicit provider registration/callback errors, keyed like ProviderStates. */
	ProviderErrors: Map<string, string>;

	/** Whether one coalesced microtask provider refresh is pending. */
	ProviderRefreshScheduled: boolean;

	/** Terminal ids that have already reported shell-integration activation. */
	IntegrationActivated: Set<number>;

	/** Most recent command line and cwd per terminal, until the next `D` event. */
	InflightExecution: Map<number, ShellExecutionSnapshot>;

	/** Terminal ids that have already reported `interactedWith=true`. */
	InteractedTerminals: Set<number>;

	/** Trailing unterminated OSC 633 sequence per terminal, carried to the next chunk. */
	PendingOSC633: Map<number, string>;
}
