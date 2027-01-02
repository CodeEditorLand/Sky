/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Handler/Result/HandleTestResult.ts: handles a per-test result state change and applies it to the live result
 *
 * @module Bridge/InstallTests/Function/Handler/Result/HandleTestResult
 */

import { Relay } from "../../../../Relay.js";

import ForwardToWorkbench from "../../Bridge/ForwardToWorkbench.js";

import GetTestResultService from "../../Service/GetTestResultService.js";

import EnsureTask from "../../Run/EnsureTask.js";

import type Handler from "../../../Type/Handler.js";

/**
 * Individual test result state change (passed/failed/errored/skipped/queued/started).
 * The workbench state is primarily applied from `sky://tests/run-updated`; this
 * handler also applies the state when the result/test already exists so direct
 * `sky://tests/result` emitters (provider `PublishTestResults`) still update the
 * tree. Applying the same state twice is idempotent.
 */
const HandleTestResult: Handler = (Payload: any): void => {
	try {
		Relay("cel:tests:result", Payload);
	} catch {
		/* swallow */
	}

	ForwardToWorkbench("onTestResult", [Payload]);

	const Results = GetTestResultService();

	if (!Results) return;

	const RunID = String(Payload?.runId ?? Payload?.RunIdentifier ?? "");

	const TestID = String(
		Payload?.testID ?? Payload?.testId ?? Payload?.TestIdentifier ?? "",
	);

	if (!RunID || !TestID) return;

	let Result: any = null;

	try {
		Result = Results.getResult?.(RunID) ?? null;
	} catch {
		Result = null;
	}

	if (!Result) return;

	if (
		typeof Result.getStateById === "function" &&
		!Result.getStateById(TestID)
	) {
		return;
	}

	const ControllerID = String(
		Payload?.controllerID ??
			Payload?.controllerId ??
			Payload?.ControllerIdentifier ??
			"",
	);

	const Tasks = Array.isArray(Result.tasks) ? Result.tasks : [];

	let TaskID = String(Payload?.taskId ?? "");

	if (!TaskID && Tasks.length) {
		TaskID = String(Tasks[0]?.id ?? "");
	}

	if (!TaskID) TaskID = "run";

	EnsureTask(Result, TaskID, ControllerID);

	if (typeof Result.updateState === "function") {
		try {
			Result.updateState(
				TestID,

				TaskID,

				typeof Payload?.state === "number" ? Payload.state : 0,

				Payload?.duration,
			);
		} catch {
			/* unknown task or result shape mismatch */
		}
	}
};

export default HandleTestResult;
