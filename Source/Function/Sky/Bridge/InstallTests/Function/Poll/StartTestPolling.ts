/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Poll/StartTestPolling.ts: long-polls Cocoon for captured test controller, profile and diff events with backoff
 *
 * @module Bridge/InstallTests/Function/Poll/StartTestPolling
 */

import { ResolveOperationClass } from "@codeeditorland/common/Generated/DecisionPolicy/DecisionPolicy.js";

import {
	Sleep,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";

import CocoonRequest from "../Bridge/CocoonRequest.js";

import RegisterController from "../Controller/RegisterController.js";

import UpdateController from "../Controller/UpdateController.js";

import RemoveTestProfile from "../Controller/RemoveTestProfile.js";

import PublishTestDiff from "../Diff/PublishTestDiff.js";

import RegisterTestProfile from "../Controller/RegisterTestProfile.js";

import UpdateTestProfile from "../Controller/UpdateTestProfile.js";

import TestsBridgeState from "../../Value/TestsBridgeState.js";

// Long-poll Cocoon for test controller/diff events captured from the ext
// host's `MainThreadTestingShape` calls. A failed poll backs off before
// retrying so a disconnected bridge does not spin.
const StartTestPolling = (): void => {
	let Running = false;

	const Generation = TestsBridgeState.TestsSessionGeneration;

	void (async (): Promise<void> => {
		if (Running) return;

		Running = true;

		for (;;) {
			if (Generation !== TestsBridgeState.TestsSessionGeneration) {
				Running = false;

				return;
			}

			let Response: any;

			try {
				Response = await CocoonRequest("test.poll", {
					timeoutMs:
						ResolveOperationClass("Rpc.Request")
							.TimeoutMilliseconds,
				});
			} catch {
				Response = undefined;
			}

			if (Generation !== TestsBridgeState.TestsSessionGeneration) {
				Running = false;

				return;
			}

			if (Response && Array.isArray(Response.events)) {
				for (const Event of Response.events) {
					try {
						if (Event?.kind === "controller") {
							RegisterController(
								String(Event.controllerID ?? ""),

								String(
									Event.label ?? Event.controllerID ?? "",
								),

								typeof Event.capabilities === "number"
									? Event.capabilities
									: undefined,
							);
						} else if (Event?.kind === "controller-updated") {
							UpdateController(
								String(Event.controllerID ?? ""),

								Event.patch,
							);
						} else if (
							Event?.kind === "unregister-controller"
						) {
							const ID = String(Event.controllerID ?? "");

							const Disposable =
								TestsBridgeState.RegisteredControllers.get(ID);

							TestsBridgeState.RegisteredControllers.delete(ID);

							TestsBridgeState.RegisteredAdapters.delete(ID);

							RemoveTestProfile(ID);

							try {
								Disposable?.dispose?.();
							} catch {
								/* controller already disposed */
							}
						} else if (Event?.kind === "diff") {
							PublishTestDiff(
								String(Event.controllerID ?? ""),

								Event.diff,
							);
						} else if (Event?.kind === "profile") {
							RegisterTestProfile(Event.profile);
						} else if (Event?.kind === "remove-profile") {
							RemoveTestProfile(
								String(Event.controllerID ?? ""),

								Event.profileID,
							);
						} else if (Event?.kind === "update-profile") {
							UpdateTestProfile(
								String(Event.controllerID ?? ""),

								Event.profileID,

								Event.update,
							);
						}
					} catch {
						/* one bad event must not kill the poll loop */
					}
				}

				continue;
			}

			await Sleep(
				SystemClock,

				ResolveOperationClass("Bridge.ServiceReadiness.Retry")
					.RetryMilliseconds,
			);
		}
	})();
};

export default StartTestPolling;
