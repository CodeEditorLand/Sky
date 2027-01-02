/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/CreateSkyBridgeInstallSession.ts: creates the per-install session state shared by the channel, installer and replay leaves.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/CreateSkyBridgeInstallSession
 */

import { CreateDescriptorBridge } from "../../../SurfaceDescriptorBridge.js";

import type SkyBridgeInstallSession from "../Type/SkyBridgeInstallSession.js";

import MaxWiringRetries from "../Value/MaxWiringRetries.js";

/** Creates the per-install session state shared by the channel, installer and replay leaves. */
export default (): SkyBridgeInstallSession => ({
	Cleanups: [],

	FailedChannels: [],

	FailedInstallers: [],

	ChannelRetries: new Map<string, () => Promise<void>>(),

	InstallerRuns: new Map<string, () => Promise<unknown>>(),

	WiringRetriesLeft: MaxWiringRetries,

	WiringRetryTimer: undefined,

	Replayed: false,

	RegisteredChannels: new Set<string>(),

	DescriptorBridge: CreateDescriptorBridge(),
});
