/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Channel/HandleTerminalCreate.ts: handles `sky://terminal/create`: records terminal ids, nonces and extension-instance state before the DOM relay.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Channel/HandleTerminalCreate
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";
import ScheduleTerminalProviderRefresh from "../../Provider/Refresh/ScheduleTerminalProviderRefresh.js";
import TerminalDispatch from "../Command/TerminalDispatch.js";
import CreateExtensionTerminalInstance from "../Instance/CreateExtensionTerminalInstance.js";
import QueuePendingOutput from "../Output/QueuePendingOutput.js";

/** Handles `sky://terminal/create`: records terminal ids, nonces and extension-instance state before the DOM relay. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	Raw: unknown,
): void => {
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
		Runtime.ShellIntegrationNonces.set(NumericID, shellIntegrationNonce);
	}

	if (
		typeof extHostTerminalId === "string" &&
		extHostTerminalId.length > 0 &&
		Number.isFinite(NumericID)
	) {
		Runtime.HostIDByExtHostTerminalID.set(extHostTerminalId, NumericID);
	}

	if (
		typeof pid === "number" &&
		Number.isFinite(pid) &&
		pid > 0 &&
		Number.isFinite(NumericID)
	) {
		Runtime.HostIDByProcessID.set(pid, NumericID);
	}

	if (
		Number.isFinite(NumericID) &&
		(isExtensionTerminal === true || typeof extHostTerminalId === "string")
	) {
		Runtime.ExtensionTerminalIDs.add(NumericID);

		if (isExtensionTerminal === true) {
			Runtime.ExtensionPTYIDs.add(NumericID);

			const Early = Runtime.EarlyOutput.get(NumericID);

			Runtime.EarlyOutput.delete(NumericID);

			if (typeof Early === "string" && Early.length > 0) {
				QueuePendingOutput(Runtime, NumericID, Early);
			}
		}

		CreateExtensionTerminalInstance(
			Runtime,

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

	ScheduleTerminalProviderRefresh(Runtime);
};
