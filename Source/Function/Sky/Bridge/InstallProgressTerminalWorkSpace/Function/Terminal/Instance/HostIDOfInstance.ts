/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Instance/HostIDOfInstance.ts: resolves Mountain's host terminal id for a workbench instance.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Instance/HostIDOfInstance
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";

import type TerminalInstanceLike from "../../../Type/TerminalInstanceLike.js";

/** Resolves Mountain's host terminal id for a workbench instance. */
export default (Runtime: ProgressTerminalWorkSpaceRuntime, Instance: TerminalInstanceLike): number => {
	const InstanceID =
		typeof Instance?.instanceId === "number"
			? Instance.instanceId
			: null;

	if (InstanceID !== null) {
		const HostID = Runtime.HostIDByInstanceID.get(InstanceID);

		if (typeof HostID === "number") return HostID;
	}

	const ExtHostID = Instance?.shellLaunchConfig?.extHostTerminalId;

	if (typeof ExtHostID === "string") {
		const HostID = Runtime.HostIDByExtHostTerminalID.get(ExtHostID);

		if (typeof HostID === "number") return HostID;
	}

	// A native terminal the workbench created itself has no ext-host id;
	// `sky://terminal/create` announces Mountain's host terminal id with its
	// OS process id. Matching the instance's `processId` against that map
	// resolves the id Cocoon recorded from `$acceptTerminalOpened` instead
	// of falling back to the workbench instance id Cocoon may not know.
	const ProcessID = Instance?.processId;

	if (typeof ProcessID === "number") {
		const HostID = Runtime.HostIDByProcessID.get(ProcessID);

		if (typeof HostID === "number") {
			if (InstanceID !== null) {
				Runtime.HostIDByInstanceID.set(InstanceID, HostID);
			}

			return HostID;
		}
	}

	return InstanceID ?? 0;
};
