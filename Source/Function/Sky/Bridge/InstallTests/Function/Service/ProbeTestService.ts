/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Service/ProbeTestService.ts: probes testing service availability at install time and records the available surface
 *
 * @module Bridge/InstallTests/Function/Service/ProbeTestService
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import GetTestService from "./GetTestService.js";

import GetTestProfileService from "./GetTestProfileService.js";

import GetTestResultService from "./GetTestResultService.js";

/**
 * Probe `ITestService` availability at install time so the one-shot
 * gap log fires as early as possible (before any extension creates a
 * test controller).
 */
const ProbeTestService = (): void => {
	const Svc = GetTestService();

	const Profiles = GetTestProfileService();

	const Results = GetTestResultService();

	if (Svc) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`TestService=object methods=${
				Object.keys(Svc)
					.filter((K) => typeof Svc[K] === "function")
					.join(",") || "(none)"
			} TestProfileService=${Profiles ? "object" : "null"} TestResultService=${
				Results ? "object" : "null"
			}`,

			{
				Source: "InstallTests.ts:2372",
				Tag: "cel-services",
			},
		);
	}
};

export default ProbeTestService;
