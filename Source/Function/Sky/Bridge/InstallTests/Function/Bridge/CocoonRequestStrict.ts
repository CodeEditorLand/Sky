/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Bridge/CocoonRequestStrict.ts: sends one `cocoon:request` and reports transport failure instead of collapsing it into `undefined`
 *
 * @module Bridge/InstallTests/Function/Bridge/CocoonRequestStrict
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import { HostInvoke } from "../../../../../Polyfill/Host.js";

/**
 * Strict `cocoon:request` used by the ext-host testing callbacks: carries the
 * transport failure to the caller instead of collapsing it into `undefined`.
 */
const CocoonRequestStrict = async (
	Method: string,

	Payload: unknown,
): Promise<{ ok: true; value: any } | { ok: false; error: string }> => {
	try {
		const Call = HostInvoke();

		if (typeof Call !== "function") {
			return { error: "host invoke unavailable", ok: false };
		}

		return {
			ok: true,

			value: await Call("MountainIPCInvoke", {
				method: Channel.CocoonRequest,

				params: [Method, Payload],
			}),
		};
	} catch (Failure) {
		return {
			error: Failure instanceof Error ? Failure.message : String(Failure),

			ok: false,
		};
	}
};

export default CocoonRequestStrict;
