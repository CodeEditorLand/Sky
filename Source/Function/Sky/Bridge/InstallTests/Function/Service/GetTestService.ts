/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Service/GetTestService.ts: reads the workbench `ITestService` from the service registry
 *
 * @module Bridge/InstallTests/Function/Service/GetTestService
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

/**
 * Check whether `ITestService` is available. Returns the service
 * object or `null` so callers can gracefully degrade.
 */
const GetTestService = (): any => {
	try {
		return ReadCelService<any>(CelServiceKey.TestService) ?? null;
	} catch {
		return null;
	}
};

export default GetTestService;
