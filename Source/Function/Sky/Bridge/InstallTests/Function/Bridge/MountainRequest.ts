/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Bridge/MountainRequest.ts: sends one `MountainIPCInvoke` request to Mountain
 *
 * @module Bridge/InstallTests/Function/Bridge/MountainRequest
 */

import { HostInvoke } from "../../../../../Polyfill/Host.js";

/** Sends one `MountainIPCInvoke` command to Mountain (no Cocoon hop). */
const MountainRequest = async (
	Method: string,

	Payload: unknown,
): Promise<any> => {
	try {
		const Call = HostInvoke();

		if (!Call) return undefined;

		return await Call("MountainIPCInvoke", {
			method: Method,

			params: [Payload],
		});
	} catch {
		return undefined;
	}
};

export default MountainRequest;
