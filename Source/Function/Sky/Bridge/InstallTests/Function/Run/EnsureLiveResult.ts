/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Run/EnsureLiveResult.ts: creates a minimal live result for a run Sky learned about, or returns the existing one
 *
 * @module Bridge/InstallTests/Function/Run/EnsureLiveResult
 */

import TestsBridgeState from "../../Value/TestsBridgeState.js";

/**
 * Create a minimal live result for a run Sky learned about from Mountain, or
 * return the existing one. Workbench-initiated runs already own a result with
 * the same run id, so this is a no-op for them.
 */
const EnsureLiveResult = (
	Results: any,

	RunID: string,

	ControllerID: string,
): any => {
	if (
		!Results ||
		typeof Results.getResult !== "function" ||
		typeof Results.createLiveResult !== "function"
	) {
		return null;
	}

	try {
		const Existing = Results.getResult(RunID);

		if (Existing) return Existing;

		const Created = Results.createLiveResult({
			continuous: false,

			controllerId: ControllerID,

			exclude: [],

			id: RunID,

			include: [],

			persist: true,

			preserveFocus: true,
		});

		TestsBridgeState.SkyCreatedRuns.add(RunID);

		return Created;
	} catch {
		return null;
	}
};

export default EnsureLiveResult;
