/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Installers/RunGeneratedInstallers.ts: runs the generated Parallel installer rows concurrently then the After rows sequentially.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Installers/RunGeneratedInstallers
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { SkyBridgeInstallers } from "../../../../../../../Generated/Bridge/SkyBridgeAdapters/InstallerOrder.js";
import type SkyBridgeHydratedModules from "../../Type/SkyBridgeHydratedModules.js";
import type SkyBridgeInstallSession from "../../Type/SkyBridgeInstallSession.js";
import InstallerThunk from "./InstallerThunk.js";
import RunInstaller from "./RunInstaller.js";

// The sub-installers are independent of one another - install them
// concurrently instead of awaiting each in sequence. Generated
// `SkyBridgeInstallers` rows own the registration order and channel
// ownership (Maintain Codegen SkyBridgeAdapters -> InstallerOrder.ts); the
// thunk dispatch below only wires each installer's dependencies. The one
// real ordering dependency (InstallStatusbar's returned `SetOrUpdateEntry`
// feeds InstallDeadChannelListeners) stays chained inside a single thunk;
// the replay drain at the end of this function stays LAST so every listener
// is registered before buffered events re-emit.
/** Runs the generated Parallel installer rows concurrently then the After rows sequentially. */
const RunGeneratedInstallers = async (
	Session: SkyBridgeInstallSession,

	Modules: SkyBridgeHydratedModules,
): Promise<void> => {
	const ParallelInstallers: Promise<void>[] = [];

	for (const Row of SkyBridgeInstallers) {
		if (Row.Phase !== "Parallel") continue;

		const Thunk = InstallerThunk(Session, Modules, Row.Name);

		if (!Thunk) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,
				`installer ${Row.Name}: generated ownership row has no Sky thunk`,
				{ Source: "Function/InstallSkyBridge.ts", Tag: "sky-bridge" },
			);

			continue;
		}

		ParallelInstallers.push(RunInstaller(Session, Row.Name, Thunk));
	}

	await Promise.all(ParallelInstallers);

	for (const Row of SkyBridgeInstallers) {
		if (Row.Phase !== "After") continue;

		const Thunk = InstallerThunk(Session, Modules, Row.Name);

		if (!Thunk) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,
				`installer ${Row.Name}: generated ownership row has no Sky thunk`,
				{ Source: "Function/InstallSkyBridge.ts", Tag: "sky-bridge" },
			);

			continue;
		}

		await RunInstaller(Session, Row.Name, Thunk);
	}
};
export default RunGeneratedInstallers;
