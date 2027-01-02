/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Controller/RemoveTestProfile.ts: removes one or every test run profile for a controller
 *
 * @module Bridge/InstallTests/Function/Controller/RemoveTestProfile
 */

import { SkyTestingAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/Testing.js";
import TestsBridgeState from "../../Value/TestsBridgeState.js";
import GetTestProfileService from "../Service/GetTestProfileService.js";

/** Remove one (or every) test run profile for a controller. */
const RemoveTestProfile = (
	ControllerID: string,

	ProfileID?: string | number,
): void => {
	if (SkyTestingAdapter.NativeExtensionHostOwns()) return;

	const Profiles = GetTestProfileService();

	if (!Profiles || typeof Profiles.removeProfile !== "function") return;

	const NormalizedProfileID =
		ProfileID === undefined || ProfileID === null
			? undefined
			: Number.isFinite(Number(ProfileID))
				? Number(ProfileID)
				: ProfileID;

	const Pending = TestsBridgeState.PendingProfiles.get(ControllerID);

	if (Pending) {
		if (NormalizedProfileID === undefined) {
			TestsBridgeState.PendingProfiles.delete(ControllerID);
		} else {
			Pending.delete(String(NormalizedProfileID));
		}
	}

	if (NormalizedProfileID === undefined) {
		const Prefix = `${ControllerID}\u0000`;

		for (const Key of TestsBridgeState.AppliedProfileKeys) {
			if (Key.indexOf(Prefix) === 0)
				TestsBridgeState.AppliedProfileKeys.delete(Key);
		}
	} else {
		TestsBridgeState.AppliedProfileKeys.delete(
			`${ControllerID}\u0000${String(NormalizedProfileID)}`,
		);
	}

	try {
		Profiles.removeProfile(ControllerID, NormalizedProfileID);
	} catch {
		/* profile service may not know the controller */
	}
};

export default RemoveTestProfile;
