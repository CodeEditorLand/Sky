/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Bridge/ReadServices.ts: resolves the live `__CEL_SERVICES__` bag, or `undefined` when absent
 *
 * @module Bridge/InstallNotebooks/Function/Bridge/ReadServices
 */

import { ReadCelService } from "../../../Services.Registry.js";

/** Resolves the live `__CEL_SERVICES__` bag, or `undefined` when absent. */
const ReadServices = (): any => {
	try {
		return ReadCelService();
	} catch {
		return undefined;
	}
};

export default ReadServices;

