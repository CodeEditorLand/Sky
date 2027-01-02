/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/InstallSkyBridgeOnce.ts: one install pass: hydrate modules, register channels, run installers, then drain replay.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/InstallSkyBridgeOnce
 */

import BeginReplayDrain from "./Replay/BeginReplayDrain.js";

import RegisterBridgeCleanups from "./Cleanup/RegisterBridgeCleanups.js";

import InstallCleanupHook from "./Cleanup/InstallCleanupHook.js";

import ScheduleDiagnosticsProbes from "./Diagnostics/ScheduleDiagnosticsProbes.js";

import CreateSkyBridgeInstallSession from "./CreateSkyBridgeInstallSession.js";

import HydrateBridgeModules from "./HydrateBridgeModules.js";

import RegisterDirectChannels from "./Channels/RegisterDirectChannels.js";

import RunGeneratedInstallers from "./Installers/RunGeneratedInstallers.js";

import LaunchIconThemes from "./Installers/LaunchIconThemes.js";

import LaunchInlineCompletions from "./Installers/LaunchInlineCompletions.js";

import LaunchLanguageFeatures from "./Installers/LaunchLanguageFeatures.js";

/**
 * One install pass: hydrate the extracted bridge modules, run every
 * sub-installer through `RunInstaller`, register the tree-view and native
 * listeners, install the cleanup hook, then replay buffered events when the
 * bridge is complete.
 */
export default async (): Promise<void> => {
	const Session = CreateSkyBridgeInstallSession();

	RegisterBridgeCleanups(Session);

	ScheduleDiagnosticsProbes();

	const Modules = await HydrateBridgeModules();

	await RegisterDirectChannels(Session);

	await RunGeneratedInstallers(Session, Modules);

	LaunchIconThemes();

	LaunchInlineCompletions(Session);

	LaunchLanguageFeatures(Session);

	InstallCleanupHook(Session);

	// Always surface via stdout so Mountain captures it under [Cocoon stdout].
	if (typeof process !== "undefined" && process.stdout) {
		process.stdout.write(
			"[SkyBridge] All sky:// event channels registered\n",
		);
	}

	await BeginReplayDrain(Session);
};
