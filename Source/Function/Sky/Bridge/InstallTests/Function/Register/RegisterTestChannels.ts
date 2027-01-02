/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Register/RegisterTestChannels.ts: registers every guarded test channel handler through the shared installer registration port
 *
 * @module Bridge/InstallTests/Function/Register/RegisterTestChannels
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type Handler from "../../Type/Handler.js";
import HandleControllerCreated from "../Handler/Controller/HandleControllerCreated.js";
import HandleDiff from "../Handler/Diff/HandleDiff.js";
import HandleProfile from "../Handler/Profile/HandleProfile.js";
import HandleProfileRemoved from "../Handler/Profile/HandleProfileRemoved.js";
import HandleProfileUpdated from "../Handler/Profile/HandleProfileUpdated.js";
import HandleCoverage from "../Handler/Result/HandleCoverage.js";
import HandleTestResult from "../Handler/Result/HandleTestResult.js";
import HandleRunEnded from "../Handler/Run/HandleRunEnded.js";
import HandleRunStarted from "../Handler/Run/HandleRunStarted.js";
import HandleRunUpdated from "../Handler/Run/HandleRunUpdated.js";
import HandleTaskFinished from "../Handler/Task/HandleTaskFinished.js";
import HandleTaskStarted from "../Handler/Task/HandleTaskStarted.js";
import HandleTestProviderRunStarted from "../Handler/TestProvider/HandleTestProviderRunStarted.js";
import HandleTestProviderRunStatusChanged from "../Handler/TestProvider/HandleTestProviderRunStatusChanged.js";
import RegisterGuarded from "./RegisterGuarded.js";

/**
 * Register test-related channel handlers.
 *
 * Channels:
 *   - `sky://tests/controller-created` → new TestController created
 *   - `sky://tests/run-started`         → TestRun.begin() / run start
 *   - `sky://tests/run-updated`         → ordered ext-host run updates
 *   - `sky://tests/run-ended`           → TestRun.end() with results
 *   - `sky://tests/task-started`        → run task started
 *   - `sky://tests/task-finished`       → run task finished
 *   - `sky://tests/result`              → per-item state change (DOM relay)
 *   - `sky://tests/coverage`            → coverage payload (applied + DOM relay)
 *   - `sky://tests/profile`             → run profile published
 *   - `sky://tests/profile-updated`     → run profile configuration updated
 *   - `sky://tests/profile-removed`     → run profile removed
 *   - `sky://tests/diff`                → test diff batch published
 *   - `sky://test/run-started`          → Mountain TestProvider run started
 *   - `sky://test/run-status-changed`   → Mountain TestProvider run status
 */
const RegisterTestChannels = async (
	Register: (Channel: string, Handler: Handler) => Promise<void>,
): Promise<void> => {
	await RegisterGuarded(Register, SkyEvent.TestsDiff, HandleDiff);

	await RegisterGuarded(Register, SkyEvent.TestsRunUpdated, HandleRunUpdated);

	await RegisterGuarded(
		Register,

		SkyEvent.TestsTaskStarted,

		HandleTaskStarted,
	);

	await RegisterGuarded(
		Register,

		SkyEvent.TestsTaskFinished,

		HandleTaskFinished,
	);

	await RegisterGuarded(Register, SkyEvent.TestsCoverage, HandleCoverage);

	await RegisterGuarded(Register, SkyEvent.TestsProfile, HandleProfile);

	await RegisterGuarded(
		Register,

		SkyEvent.TestsProfileUpdated,

		HandleProfileUpdated,
	);

	await RegisterGuarded(
		Register,

		SkyEvent.TestsProfileRemoved,

		HandleProfileRemoved,
	);

	await RegisterGuarded(
		Register,

		SkyEvent.TestsControllerCreated,

		HandleControllerCreated,
	);

	await RegisterGuarded(Register, SkyEvent.TestsRunStarted, HandleRunStarted);

	await RegisterGuarded(Register, SkyEvent.TestsRunEnded, HandleRunEnded);

	await RegisterGuarded(Register, SkyEvent.TestsResult, HandleTestResult);

	await RegisterGuarded(
		Register,

		SkyEvent.TestRunStarted,

		HandleTestProviderRunStarted,
	);

	await RegisterGuarded(
		Register,

		SkyEvent.TestRunStatusChanged,

		HandleTestProviderRunStatusChanged,
	);
};

export default RegisterTestChannels;
