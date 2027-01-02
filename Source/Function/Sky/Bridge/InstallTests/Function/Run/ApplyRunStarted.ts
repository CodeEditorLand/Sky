/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Run/ApplyRunStarted.ts: applies a run-started payload to `ITestResultService` without relaying it
 *
 * @module Bridge/InstallTests/Function/Run/ApplyRunStarted
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import GetTestResultService from "../Service/GetTestResultService.js";

import TestsBridgeState from "../../Value/TestsBridgeState.js";

/**
 * Apply a run-started payload to `ITestResultService` without relaying it, so
 * both `sky://tests/run-started` and the legacy `sky://test/run-started` relay
 * share one idempotent path.
 */
const ApplyRunStarted = (Payload: any): void => {
	const Results = GetTestResultService();

	if (!Results || typeof Results.createLiveResult !== "function") return;

	const RunID = String(
		Payload?.runId ??
			Payload?.id ??
			Payload?.RunIdentifier ??
			Payload?.runID ??
			"",
	);

	const ControllerID = String(
		Payload?.controllerID ??
			Payload?.controllerId ??
			Payload?.ControllerIdentifier ??
			"",
	);

	if (!RunID) return;

	try {
		if (
			typeof Results.getResult === "function" &&
			Results.getResult(RunID)
		) {
			return;
		}
	} catch {
		/* fall through to create */
	}

	const ProfileID = String(
		Payload?.profileID ??
			Payload?.profileId ??
			Payload?.profile?.id ??
			Payload?.ProfileIdentifier ??
			"",
	);

	const ProfileNumber = Number(ProfileID);

	const Group = Number.isFinite(Number(Payload?.group ?? Payload?.Group))
		? Number(Payload?.group ?? Payload?.Group)
		: 2;

	const RawInclude = Array.isArray(Payload?.include)
		? Payload.include
		: Array.isArray(Payload?.testIds)
			? Payload.testIds
			: Array.isArray(Payload?.testIDs)
				? Payload.testIDs
				: [];

	const Include =
		RawInclude.length > 0 ? RawInclude : ControllerID ? [ControllerID] : [];

	const Exclude = Array.isArray(Payload?.exclude) ? Payload.exclude : [];

	try {
		Results.createLiveResult({
			continuous: !!Payload?.continuous,

			controllerId: ControllerID,

			exclude: Exclude,

			id: RunID,

			include: Include,

			persist: Payload?.persist !== false,

			preserveFocus: Payload?.preserveFocus !== false,

			profile:
				ProfileID && Number.isFinite(ProfileNumber)
					? { group: Group, id: ProfileNumber }
					: undefined,
		});

		TestsBridgeState.SkyCreatedRuns.add(RunID);
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Tests] createLiveResult failed: ${String(Error)}`,

			{
				Source: "InstallTests.ts:1700",
				Tag: "sky-bridge",
			},
		);
	}
};

export default ApplyRunStarted;
