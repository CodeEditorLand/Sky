/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Controller/RegisterTestProfile.ts: registers one ext-host test run profile with the workbench profile service
 *
 * @module Bridge/InstallTests/Function/Controller/RegisterTestProfile
 */

import { SkyTestingAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/Testing.js";

import GetTestProfileService from "../Service/GetTestProfileService.js";

import TestsBridgeState from "../../Value/TestsBridgeState.js";

/** Register one ext-host test run profile with the workbench profile service. */
const RegisterTestProfile = (Profile: any): void => {
	if (SkyTestingAdapter.NativeExtensionHostOwns()) return;

	if (!Profile || typeof Profile !== "object") return;

	const Profiles = GetTestProfileService();

	if (!Profiles || typeof Profiles.addProfile !== "function") return;

	// Upstream `ITestRunProfile` uses `controllerId`/`profileId` (numeric);
	// accept the legacy `controllerID`/`profileID` spellings too.
	const ControllerID = String(
		Profile?.controllerId ?? Profile?.controllerID ?? "",
	);

	const ProfileIDValue = Profile?.profileId ?? Profile?.profileID;

	const ProfileID = String(ProfileIDValue ?? "");

	if (!ControllerID || !ProfileID) return;

	const ProfileIDNumber = Number(ProfileIDValue);

	const NormalizedProfile = {
		...Profile,

		controllerId: ControllerID,

		group: Number.isFinite(Number(Profile.group))
			? Number(Profile.group)
			: 0,

		hasConfigurationHandler: !!Profile.hasConfigurationHandler,

		isDefault: !!Profile.isDefault,

		label: String(Profile.label ?? ""),

		profileId: Number.isFinite(ProfileIDNumber)
			? ProfileIDNumber
			: ProfileIDValue,

		supportsContinuousRun: !!Profile.supportsContinuousRun,

		tag: Profile.tag ?? null,
	};

	const Controller = TestsBridgeState.RegisteredAdapters.get(ControllerID);

	if (!Controller) {
		let Pending = TestsBridgeState.PendingProfiles.get(ControllerID);

		if (!Pending) {
			Pending = new Map();

			TestsBridgeState.PendingProfiles.set(ControllerID, Pending);
		}

		Pending.set(ProfileID, Profile);

		return;
	}

	try {
		const Key = `${ControllerID}\u0000${ProfileID}`;

		let Known = TestsBridgeState.AppliedProfileKeys.has(Key);

		if (!Known && typeof Profiles.getControllerProfiles === "function") {
			try {
				const Existing = Profiles.getControllerProfiles(ControllerID);

				Known =
					Array.isArray(Existing) &&
					Existing.some(
						(Each: any) =>
							String(Each?.profileId ?? Each?.profileID) ===
							ProfileID,
					);
			} catch {
				/* keep the local dedupe answer */
			}
		}

		if (Known && typeof Profiles.updateProfile === "function") {
			Profiles.updateProfile(
				ControllerID,

				NormalizedProfile.profileId,

				NormalizedProfile,
			);
		} else {
			Profiles.addProfile(Controller, NormalizedProfile);

			TestsBridgeState.AppliedProfileKeys.add(Key);
		}
	} catch {
		/* profile shape may be incomplete */
	}
};

export default RegisterTestProfile;
