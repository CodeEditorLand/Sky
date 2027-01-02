/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Handler/Run/HandleRunUpdated.ts: handles ordered ext-host test run updates and applies them to the live result
 *
 * @module Bridge/InstallTests/Function/Handler/Run/HandleRunUpdated
 */

import { Relay } from "../../../../Relay.js";

import GetTestResultService from "../../Service/GetTestResultService.js";

import EnsureLiveResult from "../../Run/EnsureLiveResult.js";

import ApplyRunUpdate from "../../Run/ApplyRunUpdate.js";

import type Handler from "../../../Type/Handler.js";

/**
 * Ordered ext-host run updates (`tests`, `state`, `messages`, `output`) from
 * Mountain's `applyTestRunUpdates` (and the direct append/state arms).
 */
const HandleRunUpdated: Handler = (Payload: any): void => {
	try {
		Relay("cel:tests:run-updated", Payload);
	} catch {
		/* swallow */
	}

	const Results = GetTestResultService();

	if (!Results) return;

	const RunID = String(
		Payload?.runId ?? Payload?.RunIdentifier ?? Payload?.id ?? "",
	);

	const ControllerID = String(
		Payload?.controllerID ??
			Payload?.controllerId ??
			Payload?.ControllerIdentifier ??
			"",
	);

	let Updates = Payload?.updates ?? Payload?.value ?? [];

	if (Updates && !Array.isArray(Updates) && Array.isArray(Updates.value)) {
		Updates = Updates.value;
	}

	if (!RunID || !Array.isArray(Updates)) return;

	let Result: any = null;

	try {
		Result = Results.getResult?.(RunID) ?? null;
	} catch {
		Result = null;
	}

	if (!Result) Result = EnsureLiveResult(Results, RunID, ControllerID);

	if (!Result) return;

	for (const Update of Updates) {
		try {
			ApplyRunUpdate(Result, ControllerID, Update);
		} catch {
			/* one bad update must not stop the batch */
		}
	}

	if (
		Result.completedAt !== undefined &&
		typeof Result.markTaskComplete === "function" &&
		Array.isArray(Result.tasks)
	) {
		for (const Task of Result.tasks) {
			if (Task?.running) {
				try {
					Result.markTaskComplete(Task.id);
				} catch {
					/* task already complete */
				}
			}
		}
	}
};

export default HandleRunUpdated;
