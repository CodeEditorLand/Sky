/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Handler/Diff/HandleDiff.ts: handles a published test diff batch
 *
 * @module Bridge/InstallTests/Function/Handler/Diff/HandleDiff
 */

import { Relay } from "../../../../Relay.js";

import PublishTestDiff from "../../Diff/PublishTestDiff.js";

import type Handler from "../../../Type/Handler.js";

/** A test diff batch was published by Mountain. */
const HandleDiff: Handler = (Payload: any): void => {
	try {
		Relay("cel:tests:diff", Payload);
	} catch {
		/* swallow */
	}

	const ControllerID = String(
		Payload?.controllerID ??
			Payload?.controllerId ??
			Payload?.controllerIdentifier ??
			Payload?.ControllerIdentifier ??
			"",
	);

	const Diff = Payload?.diff ?? Payload?.Diff;

	if (ControllerID && Array.isArray(Diff)) {
		PublishTestDiff(ControllerID, Diff);
	}
};

export default HandleDiff;
