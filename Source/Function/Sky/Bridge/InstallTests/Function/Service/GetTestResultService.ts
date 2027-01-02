/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Service/GetTestResultService.ts: resolves the workbench `ITestResultService`
 *
 * @module Bridge/InstallTests/Function/Service/GetTestResultService
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

/**
 * Resolve the workbench `ITestResultService` (`TestResultService` with the
 * `TestResults` alias).
 */
const GetTestResultService = (): any => {
	try {
		const Services = ReadCelService();

		return (
			ReadCelService<any>(CelServiceKey.TestResultService, Services) ??
			ReadCelService<any>(CelServiceKey.TestResults, Services) ??
			null
		);
	} catch {
		return null;
	}
};

export default GetTestResultService;
