/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/CreateTestsBridgeState.ts: creates the module-level mutable testing bridge state shared by the decomposed leaves
 *
 * @module Bridge/InstallTests/Function/CreateTestsBridgeState
 */

import type TestsBridgeState from "../Type/TestsBridgeState.js";

/** Creates the module-level mutable testing bridge state shared by the decomposed leaves. */
export default (): TestsBridgeState => ({
	RegisteredControllers: new Map<string, any>(),

	RegisteredAdapters: new Map<string, any>(),

	SkyCreatedRuns: new Set<string>(),

	PendingProfiles: new Map<string, Map<string, any>>(),

	AppliedProfileKeys: new Set<string>(),

	AppliedDiffSignatures: new Set<string>(),

	ExtHostTestingRegistration: null,

	CancelForwarderRegistered: false,

	WorkbenchForwardersRegistered: false,

	TestsSessionGeneration: 0,

	PendingEvents: [],

	EventHandlers: new Map(),

	ReadinessHooked: false,
});
