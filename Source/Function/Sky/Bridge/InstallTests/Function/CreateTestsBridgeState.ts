/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/CreateTestsBridgeState.ts: creates the module-level mutable testing bridge state shared by the decomposed leaves
 *
 * @module Bridge/InstallTests/Function/CreateTestsBridgeState
 */

import type TestsBridgeState from "../Type/TestsBridgeState.js";

/** Creates the module-level mutable testing bridge state shared by the decomposed leaves. */
export default (): TestsBridgeState => ({
	AppliedDiffSignatures: new Set<string>(),

	AppliedProfileKeys: new Set<string>(),

	CancelForwarderRegistered: false,

	EventHandlers: new Map(),

	ExtHostTestingRegistration: null,

	PendingEvents: [],

	PendingProfiles: new Map<string, Map<string, any>>(),

	ReadinessHooked: false,

	RegisteredAdapters: new Map<string, any>(),

	RegisteredControllers: new Map<string, any>(),

	SkyCreatedRuns: new Set<string>(),

	TestsSessionGeneration: 0,

	WorkbenchForwardersRegistered: false,
});
