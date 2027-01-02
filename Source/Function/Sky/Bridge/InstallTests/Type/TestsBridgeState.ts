/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Type/TestsBridgeState.ts: module-level mutable testing bridge state shared by the decomposed leaves
 *
 * @module Bridge/InstallTests/Type/TestsBridgeState
 */

import type Handler from "./Handler.js";

/** Module-level mutable state shared across the Sky testing bridge leaves. */
export default interface TestsBridgeState {
	/** Controller ids already handed to the workbench `ITestService`. */
	RegisteredControllers: Map<string, any>;

	/** Controller adapter instances keyed by controller id (for profile wiring). */
	RegisteredAdapters: Map<string, any>;

	/** Run ids whose live result was created by Sky (not by the workbench). */
	SkyCreatedRuns: Set<string>;

	/** Profiles received before their controller adapter was registered. */
	PendingProfiles: Map<string, Map<string, any>>;

	/** Controller/profile keys already added to the workbench profile service. */
	AppliedProfileKeys: Set<string>;

	/** Recent diff batch signatures so Mountain + poll do not double-apply. */
	AppliedDiffSignatures: Set<string>;

	/** Disposable for the workbench ext-host testing controller registration. */
	ExtHostTestingRegistration: any;

	/** Whether the workbench `onDidCancelTestRun` forwarder is subscribed. */
	CancelForwarderRegistered: boolean;

	/** Whether the workbench result/profile forwarding listeners are attached. */
	WorkbenchForwardersRegistered: boolean;

	/** Generation fence for the test-poll loop; bumped by every session reset. */
	TestsSessionGeneration: number;

	/** Queued test channel events received before the testing service is exposed. */
	PendingEvents: Array<{ Channel: string; Payload: any }>;

	/** Registered test channel handler per channel name for replay after readiness. */
	EventHandlers: Map<string, Handler>;

	/** Whether the deferred replay readiness listener is attached. */
	ReadinessHooked: boolean;
}
