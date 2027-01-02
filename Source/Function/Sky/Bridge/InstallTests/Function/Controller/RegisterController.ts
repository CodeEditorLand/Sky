/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Controller/RegisterController.ts: registers one controller adapter with the workbench `ITestService`
 *
 * @module Bridge/InstallTests/Function/Controller/RegisterController
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { SkyTestingAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/Testing.js";

import RegisterTestProfile from "./RegisterTestProfile.js";

import BuildTestController from "./BuildTestController.js";

import RegisterExtHostTesting from "../ExtHost/RegisterExtHostTesting.js";

import RegisterCancelForwarder from "../ExtHost/RegisterCancelForwarder.js";

import RegisterWorkbenchForwarders from "../ExtHost/RegisterWorkbenchForwarders.js";

import GetTestService from "../Service/GetTestService.js";

import GetTestProfileService from "../Service/GetTestProfileService.js";

import TestsBridgeState from "../../Value/TestsBridgeState.js";

/** Register one controller adapter with the workbench `ITestService`. */
const RegisterController = (
	ID: string,

	Label: string,

	Capabilities?: number,
): void => {
	if (SkyTestingAdapter.NativeExtensionHostOwns()) return;

	const Svc = GetTestService();

	if (!Svc) return;

	RegisterExtHostTesting(Svc);

	RegisterCancelForwarder(Svc);

	RegisterWorkbenchForwarders(Svc);

	if (!ID || TestsBridgeState.RegisteredControllers.has(ID)) return;

	if (typeof Svc.registerTestController !== "function") return;

	try {
		const Controller = BuildTestController(ID, Label, Capabilities);

		const Disposable = Svc.registerTestController(
			ID,

			Controller,
		);

		TestsBridgeState.RegisteredControllers.set(ID, Disposable);

		TestsBridgeState.RegisteredAdapters.set(ID, Controller);

		const Pending = TestsBridgeState.PendingProfiles.get(ID);

		if (Pending && GetTestProfileService()) {
			TestsBridgeState.PendingProfiles.delete(ID);

			for (const Profile of Pending.values()) {
				RegisterTestProfile(Profile);
			}
		}
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Tests] RegisterController failed: ${String(Error)}`,

			{
				Source: "InstallTests.ts:688",
				Tag: "sky-bridge",
			},
		);
	}
};

export default RegisterController;
