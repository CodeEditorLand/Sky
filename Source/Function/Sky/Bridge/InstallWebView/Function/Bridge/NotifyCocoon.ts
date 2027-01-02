/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Bridge/NotifyCocoon.ts: sends one `cocoon:notify` to the extension host, ignoring failures.
 *
 * @module Bridge/InstallWebView/Function/Bridge/NotifyCocoon
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import type WebViewRuntime from "../../Type/WebViewRuntime.js";

// Sends one `cocoon:notify` to the extension host, ignoring failures.
export default (
	Runtime: WebViewRuntime,
	Method: string,
	Payload: unknown,
): void => {
	const { Invoke } = Runtime.Dependencies;

	try {
		void Invoke("MountainIPCInvoke", {
			method: Channel.CocoonNotify,

			params: [Method, Payload],
		}).catch(() => null);
	} catch {
		/* swallow */
	}
};
