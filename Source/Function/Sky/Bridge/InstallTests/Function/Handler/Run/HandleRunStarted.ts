/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Handler/Run/HandleRunStarted.ts: handles a test run start notification and applies it to the live result
 *
 * @module Bridge/InstallTests/Function/Handler/Run/HandleRunStarted
 */

import { Relay } from "../../../../Relay.js";

import ForwardToWorkbench from "../../Bridge/ForwardToWorkbench.js";

import ApplyRunStarted from "../../Run/ApplyRunStarted.js";

import type Handler from "../../../Type/Handler.js";

/**
 * A TestRun has started. Extensions call `controller.createTestRun(request, name)`
 * which Cocoon forwards through Mountain → `sky://tests/run-started`.
 */
const HandleRunStarted: Handler = (Payload: any): void => {
	try {
		Relay("cel:tests:run-started", Payload);
	} catch {
		/* swallow */
	}

	ApplyRunStarted(Payload);

	ForwardToWorkbench("onTestRunStarted", [Payload]);
};

export default HandleRunStarted;
