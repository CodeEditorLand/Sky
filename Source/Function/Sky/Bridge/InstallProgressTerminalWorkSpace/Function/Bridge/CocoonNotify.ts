/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Bridge/CocoonNotify.ts: sends one `cocoon:notify` through Mountain's generic reverse bridge.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Bridge/CocoonNotify
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import HostInvoke from "../../../../../Polyfill/Host.js";

/** Sends one `cocoon:notify` through Mountain's generic reverse bridge. */
export default (Method: string, Payload: unknown): void => {
	try {
		const Tauri = HostInvoke();

		if (typeof Tauri !== "function") return;

		Tauri("MountainIPCInvoke", {
			method: Channel.CocoonNotify,
			params: [Method, Payload],
		}).catch(() => {});
	} catch {
		/* swallow */
	}
};
