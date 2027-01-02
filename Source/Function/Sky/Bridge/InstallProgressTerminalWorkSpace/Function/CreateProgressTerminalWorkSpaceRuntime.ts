/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/CreateProgressTerminalWorkSpaceRuntime.ts: creates the per-install runtime state and dependency ports.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/CreateProgressTerminalWorkSpaceRuntime
 */

import type InstallProgressTerminalWorkSpaceDependencies from "../Type/InstallProgressTerminalWorkSpaceDependencies.js";
import type ProgressTerminalWorkSpaceRuntime from "../Type/ProgressTerminalWorkSpaceRuntime.js";

/** Creates the per-install runtime state and dependency ports shared by the progress, terminal and workspace leaves. */
export default (
	Dependencies: InstallProgressTerminalWorkSpaceDependencies,
): ProgressTerminalWorkSpaceRuntime => ({
	ActiveExecutions: new Set(),

	BridgeCreatedInstances: new WeakSet(),

	CancellableProgress: new Map(),

	ClosingTerminals: new Set(),

	Dependencies,

	EarlyOutput: new Map(),

	ExtensionPTYIDs: new Set(),

	ExtensionTerminalIDs: new Set(),

	HostIDByExtHostTerminalID: new Map(),

	HostIDByInstanceID: new Map(),

	HostIDByProcessID: new Map(),

	HostInstances: new Map(),

	InflightExecution: new Map(),

	IntegrationActivated: new Set(),

	InteractedTerminals: new Set(),

	PendingCWDResolvers: new Map(),

	PendingInitialCWDResolvers: new Map(),

	PendingOSC633: new Map(),

	PendingOutput: new Map(),

	PendingOutputRetries: new Map(),

	PendingShellEnv: new Map(),

	PendingShellEnvTrusted: new Map(),

	ProfileEntries: new Map(),

	ProviderDisposables: new Map(),

	ProviderErrors: new Map(),

	ProviderRefreshScheduled: false,

	ProviderStates: new Map(),

	ShellIntegrationNonces: new Map(),
});
