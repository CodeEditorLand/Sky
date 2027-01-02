/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/ExtHost/RegisterWorkbenchForwarders.ts: mirrors workbench result and profile changes to the ext host
 *
 * @module Bridge/InstallTests/Function/ExtHost/RegisterWorkbenchForwarders
 */

import { SkyTestingAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/Testing.js";
import TestsBridgeState from "../../Value/TestsBridgeState.js";
import CocoonNotify from "../Bridge/CocoonNotify.js";
import GetTestProfileService from "../Service/GetTestProfileService.js";
import GetTestResultService from "../Service/GetTestResultService.js";

/**
 * Mirror vanilla `MainThreadTesting`'s result/profile forwarding: a completed
 * workbench-owned result is serialized and published to the ext host
 * (`ExtHostTesting$publishTestResults`), removed results are disposed
 * (`ExtHostTesting$disposeRun`), and default-profile changes are forwarded as
 * `ExtHostTesting$setDefaultRunProfiles`. Results Sky created from Mountain's
 * `sky://tests/run-started` are skipped here because Mountain publishes and
 * disposes those itself from its run registry.
 */
const RegisterWorkbenchForwarders = (_Svc: any): void => {
	if (SkyTestingAdapter.NativeExtensionHostOwns()) return;

	if (TestsBridgeState.WorkbenchForwardersRegistered) return;

	const Results = GetTestResultService();

	const Profiles = GetTestProfileService();

	if (
		(!Results || typeof Results.onResultsChanged !== "function") &&
		(!Profiles || typeof Profiles.onDidChange !== "function")
	) {
		return;
	}

	TestsBridgeState.WorkbenchForwardersRegistered = true;

	try {
		if (Results && typeof Results.onResultsChanged === "function") {
			Results.onResultsChanged((Event: any) => {
				try {
					if (Event && "completed" in Event) {
						const Serialized =
							Event.completed?.toJSONWithMessages?.();

						const RunID = String(Serialized?.id ?? "");

						if (
							!RunID ||
							TestsBridgeState.SkyCreatedRuns.has(RunID)
						)
							return;

						CocoonNotify(
							"ExtHostTesting$publishTestResults",

							[Serialized],
						);
					} else if (Event && "removed" in Event) {
						for (const Removed of Event.removed ?? []) {
							const RunID = String(Removed?.id ?? "");

							if (
								!RunID ||
								TestsBridgeState.SkyCreatedRuns.has(RunID)
							) {
								continue;
							}

							CocoonNotify("ExtHostTesting$disposeRun", [RunID]);
						}
					}
				} catch {
					/* result shape may be incomplete */
				}
			});
		}

		if (Profiles && typeof Profiles.onDidChange === "function") {
			Profiles.onDidChange(() => {
				const Defaults: Record<string, Array<string | number>> = {};

				// TestRunProfileBitset: Run = 2, Debug = 4, Coverage = 8.
				for (const Group of [2, 4, 8]) {
					try {
						const GroupDefaults =
							Profiles.getGroupDefaultProfiles?.(Group) ?? [];

						for (const Profile of GroupDefaults) {
							const ControllerID = String(
								Profile?.controllerId ??
									Profile?.controllerID ??
									"",
							);

							const ProfileID =
								Profile?.profileId ?? Profile?.profileID;

							if (
								!ControllerID ||
								ProfileID === undefined ||
								ProfileID === null
							) {
								continue;
							}

							(Defaults[ControllerID] ??= []).push(ProfileID);
						}
					} catch {
						/* profile service shape may differ */
					}
				}

				CocoonNotify(
					"ExtHostTesting$setDefaultRunProfiles",

					[Defaults],
				);
			});
		}
	} catch {
		TestsBridgeState.WorkbenchForwardersRegistered = false;
	}
};

export default RegisterWorkbenchForwarders;
