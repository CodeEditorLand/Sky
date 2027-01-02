/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/ExtHost/RegisterCancelForwarder.ts: forwards workbench test-run cancellation to the ext host through Mountain or a direct Cocoon fallback
 *
 * @module Bridge/InstallTests/Function/ExtHost/RegisterCancelForwarder
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { SkyTestingAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/Testing.js";
import TestsBridgeState from "../../Value/TestsBridgeState.js";
import CocoonNotify from "../Bridge/CocoonNotify.js";
import MountainEffect from "../Bridge/MountainEffect.js";

/**
 * Forward workbench test-run cancellation to the ext host's
 * `$cancelExtensionTestRun(runId, taskId)` through Mountain's standalone
 * `cancelExtensionTestRun` Track effect, falling back to a direct
 * `cocoon:notify` when the effect route is unavailable.
 */
const RegisterCancelForwarder = (Svc: any): void => {
	if (SkyTestingAdapter.NativeExtensionHostOwns()) return;

	if (
		TestsBridgeState.CancelForwarderRegistered ||
		!Svc ||
		typeof Svc.onDidCancelTestRun !== "function"
	) {
		return;
	}

	TestsBridgeState.CancelForwarderRegistered = true;

	try {
		Svc.onDidCancelTestRun((Event: any) => {
			const RunID = Event?.runId;

			const TaskID = Event?.taskId;

			const Payload = [
				RunID === undefined || RunID === null || RunID === ""
					? null
					: RunID,

				TaskID === undefined || TaskID === null || TaskID === ""
					? null
					: TaskID,
			];

			// Prefer Mountain's standalone `cancelExtensionTestRun` Track
			// effect: it sends `$cancelExtensionTestRun` to Cocoon AND
			// finalizes Mountain's run record (`Cancelled` ->
			// `ResultsPublished`). Fall back to the direct Cocoon notification
			// when the effect route is unavailable.
			void MountainEffect("cancelExtensionTestRun", {
				runId: Payload[0],

				taskId: Payload[1],
			}).then((Result) => {
				if (Result.ok) return;

				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					"[Sky:Tests] cancelExtensionTestRun effect unavailable; using direct Cocoon notification",

					{
						Source: "InstallTests.ts:RegisterCancelForwarder",
						Tag: "sky-bridge",
					},
				);

				CocoonNotify("ExtHostTesting$cancelExtensionTestRun", Payload);
			});
		});
	} catch (Error) {
		TestsBridgeState.CancelForwarderRegistered = false;

		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Tests] onDidCancelTestRun failed: ${String(Error)}`,

			{
				Source: "InstallTests.ts:1249",
				Tag: "sky-bridge",
			},
		);
	}
};

export default RegisterCancelForwarder;
