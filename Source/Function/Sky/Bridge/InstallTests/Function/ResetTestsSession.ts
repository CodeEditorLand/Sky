/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/ResetTestsSession.ts: disposes registered controllers, listeners and queued events and advances the session generation
 *
 * @module Bridge/InstallTests/Function/ResetTestsSession
 */

import TestsBridgeState from "../Value/TestsBridgeState.js";

/**
 * Dispose every registered test controller, listener and pending event and
 * advance the session generation so an in-flight poll from the previous
 * extension-host session cannot write into the next session.
 */
const ResetTestsSession = (): void => {
	TestsBridgeState.TestsSessionGeneration += 1;

	for (const Disposable of TestsBridgeState.RegisteredControllers.values()) {
		try {
			Disposable?.dispose?.();
		} catch {
			/* controller already disposed */
		}
	}

	TestsBridgeState.RegisteredControllers.clear();

	TestsBridgeState.RegisteredAdapters.clear();

	TestsBridgeState.SkyCreatedRuns.clear();

	TestsBridgeState.PendingProfiles.clear();

	TestsBridgeState.AppliedProfileKeys.clear();

	TestsBridgeState.AppliedDiffSignatures.clear();

	TestsBridgeState.PendingEvents.splice(0);

	TestsBridgeState.EventHandlers.clear();

	TestsBridgeState.ReadinessHooked = false;

	try {
		TestsBridgeState.ExtHostTestingRegistration?.dispose?.();
	} catch {
		/* ext-host testing registration already disposed */
	}

	TestsBridgeState.ExtHostTestingRegistration = null;

	TestsBridgeState.CancelForwarderRegistered = false;

	TestsBridgeState.WorkbenchForwardersRegistered = false;
};

export default ResetTestsSession;
