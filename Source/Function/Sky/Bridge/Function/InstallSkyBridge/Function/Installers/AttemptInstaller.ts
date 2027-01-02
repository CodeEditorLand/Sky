/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Installers/AttemptInstaller.ts: runs one sub-installer thunk with error isolation and records failures for retry.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Installers/AttemptInstaller
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import type SkyBridgeInstallSession from "../../Type/SkyBridgeInstallSession.js";

// Installer error isolation: every sub-installer thunk below runs
// through this wrapper so one failed installer logs its name and the
// rest of the batch still completes.
/** Runs one sub-installer thunk with error isolation and records failures for retry. */
const AttemptInstaller = async (
	Session: SkyBridgeInstallSession,

	Name: string,

	Run: () => Promise<unknown>,
): Promise<void> => {
	try {
		await Run();

		const FailedAt = Session.FailedInstallers.indexOf(Name);

		if (FailedAt !== -1) Session.FailedInstallers.splice(FailedAt, 1);
	} catch (InstallError) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`installer ${Name} failed: ${InstallError instanceof Error ? InstallError.message : String(InstallError)}`,

			{
				Source: "Function/InstallSkyBridge.ts:1583",
				Tag: "sky-bridge",
			},
		);

		if (!Session.FailedInstallers.includes(Name))
			Session.FailedInstallers.push(Name);
	}
};

export default AttemptInstaller;
