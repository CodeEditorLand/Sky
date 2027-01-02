/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Bridge/NotifyCocoon.ts: sends one `cocoon:notify` fire-and-forget reverse notification
 *
 * @module Bridge/InstallNotebooks/Function/Bridge/NotifyCocoon
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import { HostInvoke } from "../../../../../Polyfill/Host.js";

/** Sends one `cocoon:notify` fire-and-forget reverse notification. */
const NotifyCocoon = async (
	Method: string,

	Payload: unknown,
): Promise<void> => {
	try {
		const Call = HostInvoke();

		if (typeof Call !== "function") return;

		await Call("MountainIPCInvoke", {
			method: Channel.CocoonNotify,

			params: [Method, Payload],
		});
	} catch {
		/* best-effort reverse notification */
	}
};

export default NotifyCocoon;

