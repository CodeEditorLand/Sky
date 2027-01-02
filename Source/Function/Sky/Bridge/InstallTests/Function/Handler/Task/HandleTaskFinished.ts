/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Handler/Task/HandleTaskFinished.ts: handles a test run task finish and marks the task complete
 *
 * @module Bridge/InstallTests/Function/Handler/Task/HandleTaskFinished
 */

import { Relay } from "../../../../Relay.js";

import GetTestResultService from "../../Service/GetTestResultService.js";

import type Handler from "../../../Type/Handler.js";

/** A test run task finished; mark it complete on the live result. */
const HandleTaskFinished: Handler = (Payload: any): void => {
	try {
		Relay("cel:tests:task-finished", Payload);
	} catch {
		/* swallow */
	}

	const Results = GetTestResultService();

	if (!Results) return;

	const RunID = String(Payload?.runId ?? "");

	const TaskID = String(Payload?.taskId ?? "");

	if (!RunID || !TaskID) return;

	let Result: any = null;

	try {
		Result = Results.getResult?.(RunID) ?? null;
	} catch {
		Result = null;
	}

	if (!Result || typeof Result.markTaskComplete !== "function") return;

	const Task = (Array.isArray(Result.tasks) ? Result.tasks : []).find(
		(Each: any) => String(Each?.id) === TaskID,
	);

	if (Task && Task.running === false) return;

	try {
		Result.markTaskComplete(TaskID);
	} catch {
		/* task already completed or unknown */
	}
};

export default HandleTaskFinished;
