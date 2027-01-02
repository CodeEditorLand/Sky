/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Register/ReplayPendingEvents.ts: replays queued test channel events once the testing service is available
 *
 * @module Bridge/InstallTests/Function/Register/ReplayPendingEvents
 */

import RegisterExtHostTesting from "../ExtHost/RegisterExtHostTesting.js";

import RegisterCancelForwarder from "../ExtHost/RegisterCancelForwarder.js";

import RegisterWorkbenchForwarders from "../ExtHost/RegisterWorkbenchForwarders.js";

import GetTestService from "../Service/GetTestService.js";

import TestsBridgeState from "../../Value/TestsBridgeState.js";

const ReplayPendingEvents = (): void => {
	const Svc = GetTestService();

	if (!Svc) return;

	RegisterExtHostTesting(Svc);

	RegisterCancelForwarder(Svc);

	RegisterWorkbenchForwarders(Svc);

	const Events = TestsBridgeState.PendingEvents.splice(0);

	for (const Event of Events) {
		try {
			TestsBridgeState.EventHandlers.get(Event.Channel)?.(Event.Payload);
		} catch {
			/* one bad queued event must not stop the replay */
		}
	}
};

export default ReplayPendingEvents;
