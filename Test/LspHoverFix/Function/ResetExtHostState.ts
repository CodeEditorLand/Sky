/**
 * # Sky/Test/LspHoverFix/Function/ResetExtHostState.ts: detaches the ext host and clears the relay queue and document readiness.
 *
 * @module Test/LspHoverFix/Function/ResetExtHostState
 */

import DetachExtHost from "../../../../Cocoon/Source/Protocol/Server/Function/ExtHost/DetachExtHost.js";
import { ResetDocumentRelayReadiness } from "../../../../Cocoon/Source/Protocol/Server/Function/ExtHost/DocumentRelayReadiness.js";
import State from "../../../../Cocoon/Source/Protocol/Server/Value/State.js";

/** Detach the ext host and clear the pre-ready relay queue and document readiness. */
export default (): void => {
	DetachExtHost();

	ResetDocumentRelayReadiness();

	State.ExtHost = undefined;

	State.ExtHostReady = false;

	State.PendingExtHostFrames = [];

	State.PendingExtHostBytes = 0;
};
