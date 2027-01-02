/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Bridge/InvokeMountain.ts: sends one `MountainIPCInvoke` call and resolves `undefined` on failure
 *
 * @module Bridge/InstallNotebooks/Function/Bridge/InvokeMountain
 */

import { HostInvoke } from "../../../../../Polyfill/Host.js";

/** Sends one `MountainIPCInvoke` call and resolves `undefined` on failure. */
const InvokeMountain = async (
	Method: string,

	Params: unknown[],
): Promise<any> => {
	try {
		const Call = HostInvoke();

		if (typeof Call !== "function") return undefined;

		return await Call("MountainIPCInvoke", {
			method: Method,

			params: Params,
		});
	} catch {
		return undefined;
	}
};

export default InvokeMountain;

