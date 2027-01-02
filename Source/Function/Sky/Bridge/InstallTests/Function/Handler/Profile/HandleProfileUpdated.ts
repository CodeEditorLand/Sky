/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Handler/Profile/HandleProfileUpdated.ts: handles a test run profile configuration update
 *
 * @module Bridge/InstallTests/Function/Handler/Profile/HandleProfileUpdated
 */

import { Relay } from "../../../../Relay.js";

import UpdateTestProfile from "../../Controller/UpdateTestProfile.js";

import type Handler from "../../../Type/Handler.js";

/** A run profile configuration was updated (`updateTestRunConfig`). */
const HandleProfileUpdated: Handler = (Payload: any): void => {
	try {
		Relay("cel:tests:profile-updated", Payload);
	} catch {
		/* swallow */
	}

	const ControllerID = String(
		Payload?.controllerID ?? Payload?.controllerId ?? "",
	);

	if (!ControllerID) return;

	UpdateTestProfile(
		ControllerID,

		Payload?.profileID ?? Payload?.profileId,

		Payload?.update ?? {},
	);
};

export default HandleProfileUpdated;
