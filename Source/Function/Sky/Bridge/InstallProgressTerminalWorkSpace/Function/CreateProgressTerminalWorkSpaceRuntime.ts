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
	Dependencies,

	CancellableProgress: new Map(),

	ExtensionTerminalIDs: new Set(),

	ShellIntegrationNonces: new Map(),

	ExtensionPTYIDs: new Set(),

	ClosingTerminals: new Set(),

	BridgeCreatedInstances: new WeakSet(),

	HostInstances: new Map(),

	HostIDByInstanceID: new Map(),

	HostIDByProcessID: new Map(),

	HostIDByExtHostTerminalID: new Map(),

	PendingOutput: new Map(),

	EarlyOutput: new Map(),

	PendingOutputRetries: new Map(),

	PendingCWDResolvers: new Map(),

	PendingInitialCWDResolvers: new Map(),

	PendingShellEnvTrusted: new Map(),

	ActiveExecutions: new Set(),

	PendingShellEnv: new Map(),

	ProviderStates: new Map(),

	ProviderDisposables: new Map(),

	ProfileEntries: new Map(),

	ProviderErrors: new Map(),

	ProviderRefreshScheduled: false,

	IntegrationActivated: new Set(),

	InflightExecution: new Map(),

	InteractedTerminals: new Set(),

	PendingOSC633: new Map(),
});
