/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Handler/Profile/HandleProfileRemoved.ts: handles a test run profile removal
 *
 * @module Bridge/InstallTests/Function/Handler/Profile/HandleProfileRemoved
 */

import { Relay } from "../../../../Relay.js";

import RemoveTestProfile from "../../Controller/RemoveTestProfile.js";

import type Handler from "../../../Type/Handler.js";

/** A run profile was removed (`removeTestProfile`). */
const HandleProfileRemoved: Handler = (Payload: any): void => {
	try {
		Relay("cel:tests:profile-removed", Payload);
	} catch {
		/* swallow */
	}

	const ControllerID = String(
		Payload?.controllerID ?? Payload?.controllerId ?? "",
	);

	if (!ControllerID) return;

	RemoveTestProfile(
		ControllerID,

		Payload?.profileID ?? Payload?.profileId,
	);
};

export default HandleProfileRemoved;
