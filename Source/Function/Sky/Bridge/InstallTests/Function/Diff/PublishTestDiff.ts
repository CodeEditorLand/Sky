/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Diff/PublishTestDiff.ts: publishes one ext-host test diff batch to the workbench `ITestService`
 *
 * @module Bridge/InstallTests/Function/Diff/PublishTestDiff
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { SkyTestingAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/Testing.js";
import TestsBridgeState from "../../Value/TestsBridgeState.js";
import ReviveDiffOp from "../Revive/ReviveDiffOp.js";
import GetTestService from "../Service/GetTestService.js";
import StableJSON from "./StableJSON.js";

/** Publish one ext-host test diff batch to the workbench `ITestService`. */
const PublishTestDiff = (ControllerID: string, Diff: unknown): void => {
	if (SkyTestingAdapter.NativeExtensionHostOwns()) return;

	const Svc = GetTestService();

	if (!Svc || typeof Svc.publishDiff !== "function" || !Array.isArray(Diff)) {
		return;
	}

	let Signature = "";

	try {
		Signature = `${ControllerID}\u0000${JSON.stringify(StableJSON(Diff))}`;

		if (TestsBridgeState.AppliedDiffSignatures.has(Signature)) return;

		TestsBridgeState.AppliedDiffSignatures.add(Signature);

		if (TestsBridgeState.AppliedDiffSignatures.size > 512) {
			const First =
				TestsBridgeState.AppliedDiffSignatures.values().next().value;

			if (First !== undefined)
				TestsBridgeState.AppliedDiffSignatures.delete(First);
		}
	} catch {
		/* an unserializable batch still applies below */
	}

	try {
		Svc.publishDiff(
			ControllerID,

			Diff.map(ReviveDiffOp),
		);
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Tests] PublishTestDiff failed: ${String(Error)}`,

			{
				Source: "InstallTests.ts:918",
				Tag: "sky-bridge",
			},
		);
	}
};

export default PublishTestDiff;
