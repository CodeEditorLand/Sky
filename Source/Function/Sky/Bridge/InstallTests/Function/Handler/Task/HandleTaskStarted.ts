/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Handler/Task/HandleTaskStarted.ts: handles a test run task start and adds the task to the live result
 *
 * @module Bridge/InstallTests/Function/Handler/Task/HandleTaskStarted
 */

import { Relay } from "../../../../Relay.js";

import GetTestResultService from "../../Service/GetTestResultService.js";

import EnsureLiveResult from "../../Run/EnsureLiveResult.js";

import type Handler from "../../../Type/Handler.js";

/** A test run task started; add it to the live result. */
const HandleTaskStarted: Handler = (Payload: any): void => {
	try {
		Relay("cel:tests:task-started", Payload);
	} catch {
		/* swallow */
	}

	const Results = GetTestResultService();

	if (!Results) return;

	const RunID = String(Payload?.runId ?? "");

	const Task = Payload?.task ?? Payload;

	if (!RunID || !Task || typeof Task !== "object") return;

	let Result: any = null;

	try {
		Result = Results.getResult?.(RunID) ?? null;
	} catch {
		Result = null;
	}

	if (!Result) {
		Result = EnsureLiveResult(
			Results,

			RunID,

			String(
				Payload?.controllerID ??
					Payload?.controllerId ??
					Task?.ctrlId ??
					Task?.ctrlID ??
					"",
			),
		);
	}

	if (!Result || typeof Result.addTask !== "function") return;

	const TaskID = String(Task.id ?? "");

	if (!TaskID) return;

	const Existing = (Array.isArray(Result.tasks) ? Result.tasks : []).find(
		(Each: any) => String(Each?.id) === TaskID,
	);

	if (Existing) {
		if (Task.name) Existing.name = Task.name;

		const TaskControllerID = Task.ctrlId ?? Task.ctrlID;

		if (TaskControllerID) {
			Existing.ctrlId = TaskControllerID;

			Existing.ctrlID = TaskControllerID;
		}

		if (typeof Task.running === "boolean") {
			Existing.running = Task.running;
		}

		return;
	}

	try {
		const TaskControllerID = Task.ctrlId ?? Task.ctrlID;

		Result.addTask({
			...Task,

			ctrlId: TaskControllerID,

			ctrlID: TaskControllerID,

			id: TaskID,
		});
	} catch {
		/* task shape may be incomplete */
	}
};

export default HandleTaskStarted;
