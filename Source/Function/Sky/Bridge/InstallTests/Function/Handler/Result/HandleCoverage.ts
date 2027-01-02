/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Handler/Result/HandleCoverage.ts: handles test coverage and applies it to the live run task
 *
 * @module Bridge/InstallTests/Function/Handler/Result/HandleCoverage
 */

import { Relay } from "../../../../Relay.js";
import {
	CelServiceKey,
	ReadCelService,
} from "../../../../Services.Registry.js";
import type Handler from "../../../Type/Handler.js";
import GetTestResultService from "../../Service/GetTestResultService.js";

/**
 * Coverage is applied to the live run task through the accessor's
 * `ApplyTestCoverage` helper (which owns the workbench `TestCoverage` class),
 * and relayed as a DOM event for diagnostics.
 */
const HandleCoverage: Handler = (Payload: any): void => {
	try {
		Relay("cel:tests:coverage", Payload);
	} catch {
		/* swallow */
	}

	try {
		const Apply = ReadCelService(CelServiceKey.ApplyTestCoverage);

		if (typeof Apply !== "function") return;

		const Results = GetTestResultService();

		const RunID = String(
			Payload?.runId ?? Payload?.RunIdentifier ?? Payload?.id ?? "",
		);

		const TaskID = String(Payload?.taskId ?? Payload?.TaskIdentifier ?? "");

		const Coverage = Payload?.coverage ?? Payload?.Coverage;

		if (!RunID || !TaskID || !Coverage) return;

		// Keep the ext-host coverage id on the serialized coverage so the
		// workbench `TestCoverage.getCoverageDetails` callback can pull the
		// detailed per-line coverage through `test.getCoverageDetails`.
		const CoverageID =
			Coverage?.id ?? Payload?.coverageID ?? Payload?.CoverageId;

		if (
			CoverageID !== undefined &&
			CoverageID !== null &&
			CoverageID !== "" &&
			typeof Coverage === "object" &&
			!Coverage.id
		) {
			Coverage.id = CoverageID;
		}

		const Result = Results?.getResult?.(RunID) ?? null;

		if (!Result) return;

		Apply(Result, TaskID, Coverage);
	} catch {
		/* swallow: the relay above already delivered the payload */
	}
};

export default HandleCoverage;
