/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Bridge/NotifyForPanel.ts: sends one `cocoon:notify` webview event to the extension host, ignoring failures.
 *
 * @module Bridge/InstallWebView/Function/Bridge/NotifyForPanel
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import { HostInvoke } from "../../../../../Polyfill/Host.js";

// Sends one `cocoon:notify` webview event to the extension host, ignoring failures.
export default (Method: string, NotifyPayload: any): void => {
	try {
		const Inv = HostInvoke();

		if (typeof Inv !== "function") return;

		Inv("MountainIPCInvoke", {
			method: Channel.CocoonNotify,
			params: [Method, NotifyPayload],
		}).catch(() => null);
	} catch {
		/* swallow */
	}
};
