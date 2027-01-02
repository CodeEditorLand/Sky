/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Bridge/CocoonRequest.ts: sends one `cocoon:request` through Mountain's generic reverse bridge.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Bridge/CocoonRequest
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import HostInvoke from "../../../../../Polyfill/Host.js";

/** Sends one `cocoon:request` through Mountain's generic reverse bridge. */
export default async (
	Method: string,

	Payload: unknown,
): Promise<{ ok: boolean; value?: any }> => {
	try {
		const Tauri = HostInvoke();

		if (typeof Tauri !== "function") {
			return { ok: false };
		}

		return {
			ok: true,

			value: await Tauri("MountainIPCInvoke", {
				method: Channel.CocoonRequest,
				params: [Method, Payload],
			}),
		};
	} catch {
		return { ok: false };
	}
};
