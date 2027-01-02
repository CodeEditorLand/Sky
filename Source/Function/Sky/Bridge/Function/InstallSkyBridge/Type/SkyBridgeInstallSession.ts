/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/SkyBridgeInstallSession.ts: per-install session state shared by the channel, installer and replay leaves.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/SkyBridgeInstallSession
 */

import type { Timer } from "@codeeditorland/common/Target/Function/Clock.js";

import type { DescriptorBridge } from "../../../SurfaceDescriptorBridge.js";

/** Per-install session state shared by the channel, installer and replay leaves. */
export default interface SkyBridgeInstallSession {
	/** Disposables and cleanup hooks run on pagehide/bridge teardown. */
	Cleanups: Array<() => void>;

	/** Channels whose listener registration failed and await a retry. */
	FailedChannels: string[];

	/** Installers that threw on their last attempt and await a retry. */
	FailedInstallers: string[];

	/** Attach closures for failed channels, keyed by channel. */
	ChannelRetries: Map<string, () => Promise<void>>;

	/** Installer thunks keyed by installer name, for bounded retry. */
	InstallerRuns: Map<string, () => Promise<unknown>>;

	/** Remaining bounded wiring retry attempts. */
	WiringRetriesLeft: number;

	/** Pending wiring retry timer, when armed. */
	WiringRetryTimer: Timer | undefined;

	/** Whether the replay drain has run. */
	Replayed: boolean;

	/** Channels already registered in this install pass (one owner per channel). */
	RegisteredChannels: Set<string>;

	/** Descriptor ownership registry for this install pass. */
	DescriptorBridge: DescriptorBridge;
}
