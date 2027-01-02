/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Handler/TestProvider/HandleTestProviderRunStatusChanged.ts: handles Mountain TestProvider run status changes
 *
 * @module Bridge/InstallTests/Function/Handler/TestProvider/HandleTestProviderRunStatusChanged
 */

import { Relay } from "../../../../Relay.js";

import ForwardToWorkbench from "../../Bridge/ForwardToWorkbench.js";

import type Handler from "../../../Type/Handler.js";

/**
 * Mountain's `sky://test/run-status-changed` carries
 * `{ RunIdentifier, Status }`; relay it for test-result mirrors.
 */
const HandleTestProviderRunStatusChanged: Handler = (Payload: any): void => {
	try {
		Relay("cel:test:run-status-changed", Payload);
	} catch {
		/* swallow */
	}

	ForwardToWorkbench("onTestRunStatusChanged", [Payload]);
};

export default HandleTestProviderRunStatusChanged;
