/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Instance/ForgetTerminalState.ts: drops every pending buffer/resolver for one terminal id.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Instance/ForgetTerminalState
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";

/** Drops every pending buffer/resolver for one terminal id. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	ID: number,
): void => {
	Runtime.PendingOutput.delete(ID);

	Runtime.EarlyOutput.delete(ID);

	Runtime.PendingOutputRetries.delete(ID);

	Runtime.PendingCWDResolvers.delete(ID);

	Runtime.PendingInitialCWDResolvers.delete(ID);

	Runtime.ActiveExecutions.delete(ID);

	Runtime.PendingShellEnv.delete(ID);

	Runtime.PendingShellEnvTrusted.delete(ID);

	Runtime.PendingOSC633.delete(ID);

	Runtime.ExtensionTerminalIDs.delete(ID);

	Runtime.ExtensionPTYIDs.delete(ID);

	Runtime.ShellIntegrationNonces.delete(ID);

	Runtime.IntegrationActivated.delete(ID);

	Runtime.InteractedTerminals.delete(ID);

	Runtime.InflightExecution.delete(ID);

	const Instance = Runtime.HostInstances.get(ID);

	Runtime.HostInstances.delete(ID);

	if (Instance && typeof Instance.instanceId === "number") {
		Runtime.HostIDByInstanceID.delete(Instance.instanceId);
	}

	for (const [ExtHostID, HostID] of [
		...Runtime.HostIDByExtHostTerminalID.entries(),
	]) {
		if (HostID === ID) {
			Runtime.HostIDByExtHostTerminalID.delete(ExtHostID);
		}
	}

	for (const [ProcessID, HostID] of [
		...Runtime.HostIDByProcessID.entries(),
	]) {
		if (HostID === ID) {
			Runtime.HostIDByProcessID.delete(ProcessID);
		}
	}
};
