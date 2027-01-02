/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Controller/UpdateTestProfile.ts: updates one test run profile configuration
 *
 * @module Bridge/InstallTests/Function/Controller/UpdateTestProfile
 */

import { SkyTestingAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/Testing.js";

import GetTestProfileService from "../Service/GetTestProfileService.js";

/** Update one test run profile configuration. */
const UpdateTestProfile = (
	ControllerID: string,

	ProfileID: string | number,

	Update: any,
): void => {
	if (SkyTestingAdapter.NativeExtensionHostOwns()) return;

	const Profiles = GetTestProfileService();

	if (!Profiles || typeof Profiles.updateProfile !== "function") return;

	try {
		Profiles.updateProfile(
			ControllerID,

			Number.isFinite(Number(ProfileID)) ? Number(ProfileID) : ProfileID,

			Update ?? {},
		);
	} catch {
		/* profile service may not know the profile */
	}
};

export default UpdateTestProfile;
