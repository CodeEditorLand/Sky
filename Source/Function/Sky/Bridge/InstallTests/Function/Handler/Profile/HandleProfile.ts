/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Handler/Profile/HandleProfile.ts: handles a published test run profile
 *
 * @module Bridge/InstallTests/Function/Handler/Profile/HandleProfile
 */

import { Relay } from "../../../../Relay.js";

import RegisterTestProfile from "../../Controller/RegisterTestProfile.js";

import type Handler from "../../../Type/Handler.js";

/** A run profile was published by an extension host. */
const HandleProfile: Handler = (Payload: any): void => {
	try {
		Relay("cel:tests:profile", Payload);
	} catch {
		/* swallow */
	}

	const Profile = Payload?.profile ?? Payload;

	if (Profile && typeof Profile === "object") {
		RegisterTestProfile(Profile);
	}
};

export default HandleProfile;
