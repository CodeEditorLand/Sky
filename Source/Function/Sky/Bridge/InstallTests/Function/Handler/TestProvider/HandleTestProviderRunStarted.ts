/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Handler/TestProvider/HandleTestProviderRunStarted.ts: handles Mountain TestProvider run start and mirrors it into the live result
 *
 * @module Bridge/InstallTests/Function/Handler/TestProvider/HandleTestProviderRunStarted
 */

import { Relay } from "../../../../Relay.js";

import ForwardToWorkbench from "../../Bridge/ForwardToWorkbench.js";

import ApplyRunStarted from "../../Run/ApplyRunStarted.js";

import type Handler from "../../../Type/Handler.js";

/**
 * Mountain's `sky://test/run-started` (TestProvider.RunTests) carries
 * `{ ControllerIdentifier, RunIdentifier }`. Relay it so Sky-side test
 * mirrors can follow the run.
 */
const HandleTestProviderRunStarted: Handler = (Payload: any): void => {
	try {
		Relay("cel:test:run-started", Payload);
	} catch {
		/* swallow */
	}

	ApplyRunStarted(Payload);

	ForwardToWorkbench("onTestRunStarted", [Payload]);
};

export default HandleTestProviderRunStarted;
