/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Service/GetTestProfileService.ts: resolves the workbench `ITestProfileService` or the test service profile fallback
 *
 * @module Bridge/InstallTests/Function/Service/GetTestProfileService
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

/**
 * Resolve the workbench `ITestProfileService` (`TestProfileService` with the
 * `TestProfiles` alias, falling back to `ITestService.testProfiles`).
 */
const GetTestProfileService = (): any => {
	try {
		const Services = ReadCelService();

		return (
			ReadCelService<any>(CelServiceKey.TestProfileService, Services) ??
			ReadCelService<any>(CelServiceKey.TestProfiles, Services) ??
			ReadCelService<any>(CelServiceKey.TestService, Services)
				?.testProfiles ??
			null
		);
	} catch {
		return null;
	}
};

export default GetTestProfileService;
