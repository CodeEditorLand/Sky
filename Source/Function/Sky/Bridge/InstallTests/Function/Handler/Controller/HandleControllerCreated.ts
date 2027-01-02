/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Handler/Controller/HandleControllerCreated.ts: handles a new test controller notification and registers its adapter
 *
 * @module Bridge/InstallTests/Function/Handler/Controller/HandleControllerCreated
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { Relay } from "../../../../Relay.js";

import RegisterController from "../../Controller/RegisterController.js";

import GetTestService from "../../Service/GetTestService.js";

import type Handler from "../../../Type/Handler.js";

/**
 * A new TestController was created via `vscode.tests.createTestController(id, label)`.
 * Cocoon stores the controller state in `Context.ExtensionRegistry` and forwards
 * the creation notification so Sky can prepare the Testing panel.
 */
const HandleControllerCreated: Handler = (Payload: any): void => {
	try {
		Relay("cel:tests:controller-created", Payload);
	} catch {
		/* swallow */
	}

	if (!GetTestService()) {
		let Logged = false;

		try {
			Logged = !!(globalThis as any).__CEL_TESTS_GAP_LOGGED;
		} catch {
			/* use default false */
		}

		if (!Logged) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				"[Sky:Tests] ITestService not exposed in __CEL_SERVICES__ - test lifecycle dispatched as cel:tests:* DOM events only (no Testing panel rendering)",

				{
					Source: "InstallTests.ts:1730",
					Tag: "sky-bridge",
				},
			);

			try {
				(globalThis as any).__CEL_TESTS_GAP_LOGGED = true;
			} catch {
				/* best effort */
			}
		}

		return;
	}

	try {
		const { controllerID, label } = Payload ?? {};

		const ID = String(
			controllerID ??
				Payload?.controllerId ??
				Payload?.ControllerIdentifier ??
				"",
		);

		if (!ID) return;

		RegisterController(
			ID,

			String(label ?? Payload?.Label ?? ID),

			typeof (Payload?.capabilities ?? Payload?.Capabilities) === "number"
				? (Payload?.capabilities ?? Payload?.Capabilities)
				: undefined,
		);
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Tests] HandleControllerCreated failed: ${String(Error)}`,

			{
				Source: "InstallTests.ts:1768",
				Tag: "sky-bridge",
			},
		);
	}
};

export default HandleControllerCreated;
