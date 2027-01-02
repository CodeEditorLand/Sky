/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Installers/RunInstaller.ts: records an installer thunk by name and attempts it through the error-isolating wrapper.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Installers/RunInstaller
 */

import AttemptInstaller from "./AttemptInstaller.js";

import type SkyBridgeInstallSession from "../../Type/SkyBridgeInstallSession.js";

/** Records an installer thunk by name and attempts it through the error-isolating wrapper. */
const RunInstaller = async (
	Session: SkyBridgeInstallSession,

	Name: string,

	Run: () => Promise<unknown>,
): Promise<void> => {
	Session.InstallerRuns.set(Name, Run);

	await AttemptInstaller(Session, Name, Run);
};
export default RunInstaller;
