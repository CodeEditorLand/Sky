/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Progress/NotifyProgressCancel.ts: tells the extension host that the user cancelled the progress with this handle.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Progress/NotifyProgressCancel
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import HostInvoke from "../../../../../Polyfill/Host.js";

/** Tell the extension host that the user cancelled the progress with this handle. */
export default (Handle: string): void => {
	try {
		const Tauri = HostInvoke();

		if (typeof Tauri !== "function") return;

		Tauri("MountainIPCInvoke", {
			method: Channel.CocoonNotify,
			params: ["progress.cancel", { handle: Handle }],
		}).catch(() => {});
	} catch {
		/* swallow */
	}
};
