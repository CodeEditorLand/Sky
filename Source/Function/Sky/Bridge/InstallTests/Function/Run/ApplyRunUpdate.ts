/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Run/ApplyRunUpdate.ts: applies one ext-host test run update to the workbench live result
 *
 * @module Bridge/InstallTests/Function/Run/ApplyRunUpdate
 */

import ReviveTestItem from "../Revive/ReviveTestItem.js";

import ReviveBuffer from "../Revive/ReviveBuffer.js";

import ReviveLocation from "../Revive/ReviveLocation.js";

import ReviveTestMessage from "../Revive/ReviveTestMessage.js";

import EnsureTask from "./EnsureTask.js";

/** Apply one ext-host test run update to the workbench live result. */
const ApplyRunUpdate = (
	Result: any,

	ControllerID: string,

	Update: any,
): void => {
	if (!Result || !Update || typeof Update !== "object") return;

	const Type = String(Update.type ?? "");

	if (Type === "tests") {
		const Tests = Array.isArray(Update.tests)
			? Update.tests
					.map((Test: any) => ReviveTestItem(Test))
					.filter((Test: any) => !!Test?.extId)
			: [];

		if (Tests.length && typeof Result.addTestChainToRun === "function") {
			Result.addTestChainToRun(ControllerID, Tests);
		}

		return;
	}

	if (Type === "state") {
		const TaskID = String(Update.taskId ?? "");

		if (!TaskID) return;

		EnsureTask(Result, TaskID, ControllerID);

		if (typeof Result.updateState === "function") {
			Result.updateState(
				String(Update.testId ?? Update.testID ?? ""),

				TaskID,

				typeof Update.state === "number" ? Update.state : 0,

				Update.duration,
			);
		}

		return;
	}

	if (Type === "messages") {
		const TaskID = String(Update.taskId ?? "");

		if (!TaskID) return;

		EnsureTask(Result, TaskID, ControllerID);

		const Messages = Array.isArray(Update.messages) ? Update.messages : [];

		if (typeof Result.appendMessage === "function") {
			for (const Raw of Messages) {
				const Message = ReviveTestMessage(Raw);

				if (!Message) continue;

				Result.appendMessage(
					String(Update.testId ?? Update.testID ?? ""),

					TaskID,

					Message,
				);
			}
		}

		return;
	}

	if (Type === "output") {
		const TaskID = String(Update.taskId ?? "");

		if (!TaskID) return;

		EnsureTask(Result, TaskID, ControllerID);

		const Buffer = ReviveBuffer(Update.output);

		if (Buffer && typeof Result.appendOutput === "function") {
			Result.appendOutput(
				Buffer,

				TaskID,

				ReviveLocation(Update.location),

				(Update.testId ?? Update.testID)
					? String(Update.testId ?? Update.testID)
					: undefined,
			);
		}
	}
};

export default ApplyRunUpdate;
