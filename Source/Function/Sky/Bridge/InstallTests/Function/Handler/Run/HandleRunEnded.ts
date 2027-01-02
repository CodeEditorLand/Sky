/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Handler/Run/HandleRunEnded.ts: handles a test run end notification and completes Sky-created results
 *
 * @module Bridge/InstallTests/Function/Handler/Run/HandleRunEnded
 */

import { Relay } from "../../../../Relay.js";

import ForwardToWorkbench from "../../Bridge/ForwardToWorkbench.js";

import GetTestResultService from "../../Service/GetTestResultService.js";

import EnsureTask from "../../Run/EnsureTask.js";

import type Handler from "../../../Type/Handler.js";

import TestsBridgeState from "../../../Value/TestsBridgeState.js";

/**
 * A TestRun has ended (`run.end()` called, or Mountain's provider run proxy
 * completed). Only results Sky created are completed here; workbench-owned
 * results are completed by `ITestService.runResolvedTests`.
 */
const HandleRunEnded: Handler = (Payload: any): void => {
	try {
		Relay("cel:tests:run-ended", Payload);
	} catch {
		/* swallow */
	}

	ForwardToWorkbench("onTestRunEnded", [Payload]);

	const Results = GetTestResultService();

	if (!Results) return;

	const RunID = String(
		Payload?.runId ?? Payload?.RunIdentifier ?? Payload?.id ?? "",
	);

	if (!RunID) return;

	let Result: any = null;

	try {
		Result = Results.getResult?.(RunID) ?? null;
	} catch {
		Result = null;
	}

	if (!Result) {
		TestsBridgeState.SkyCreatedRuns.delete(RunID);

		return;
	}

	if (
		Payload?.results &&
		typeof Payload.results === "object" &&
		Object.keys(Payload.results).length > 0 &&
		(typeof Result.getStateById !== "function" ||
			Object.keys(Payload.results).some((TestID) => {
				try {
					return !!Result.getStateById(TestID);
				} catch {
					return false;
				}
			}))
	) {
		let TaskID = String(
			(Array.isArray(Result.tasks) ? Result.tasks : [])[0]?.id ?? "",
		);

		const ControllerID = String(
			Payload?.controllerID ??
				Payload?.controllerId ??
				Payload?.ControllerIdentifier ??
				"",
		);

		if (!TaskID) {
			TaskID = "run";

			EnsureTask(Result, TaskID, ControllerID);
		}

		for (const [TestID, Record] of Object.entries(Payload.results)) {
			if (!TaskID || !Record || typeof Record !== "object") {
				continue;
			}

			if (
				typeof Result.getStateById === "function" &&
				!Result.getStateById(TestID)
			) {
				continue;
			}

			const RecordTaskID = String((Record as any).taskId ?? "") || TaskID;

			if (RecordTaskID !== TaskID) {
				EnsureTask(Result, RecordTaskID, ControllerID);
			}

			try {
				Result.updateState?.(
					TestID,

					RecordTaskID,

					typeof (Record as any).state === "number"
						? (Record as any).state
						: 0,

					(Record as any).duration,
				);
			} catch {
				/* unknown task or result shape mismatch */
			}
		}
	}

	if (
		TestsBridgeState.SkyCreatedRuns.has(RunID) &&
		Result.completedAt === undefined &&
		typeof Result.markComplete === "function"
	) {
		try {
			Result.markComplete();
		} catch {
			/* result already completed by another path */
		}
	}

	TestsBridgeState.SkyCreatedRuns.delete(RunID);
};

export default HandleRunEnded;
