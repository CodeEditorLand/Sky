/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Register/RegisterGuarded.ts: registers one test channel handler that queues payloads until the testing service exists
 *
 * @module Bridge/InstallTests/Function/Register/RegisterGuarded
 */

import { OnServicesReady } from "../../../ServiceReadiness.js";

import GetTestService from "../Service/GetTestService.js";

import ReplayPendingEvents from "./ReplayPendingEvents.js";

import type Handler from "../../Type/Handler.js";

import TestsBridgeState from "../../Value/TestsBridgeState.js";

const RegisterGuarded = async (
	Register: (Channel: string, Handler: Handler) => Promise<void>,

	Channel: string,

	Handler: Handler,
): Promise<void> => {
	TestsBridgeState.EventHandlers.set(Channel, Handler);

	await Register(Channel, (Payload: any) => {
		if (!GetTestService()) {
			TestsBridgeState.PendingEvents.push({ Channel, Payload });

			if (!TestsBridgeState.ReadinessHooked) {
				TestsBridgeState.ReadinessHooked = true;

				// Keep listening: `cel:workbench-ready` can arrive before
				// `__CEL_SERVICES__` is populated; `cel:services-ready` is
				// the event that actually carries the testing services.
				OnServicesReady(ReplayPendingEvents, { Once: false });
			}

			return;
		}

		Handler(Payload);
	});
};

export default RegisterGuarded;
