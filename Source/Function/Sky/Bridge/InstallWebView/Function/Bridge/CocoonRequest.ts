/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Bridge/CocoonRequest.ts: sends one `cocoon:request` through Mountain's generic reverse bridge and returns the ext-host reply.
 *
 * @module Bridge/InstallWebView/Function/Bridge/CocoonRequest
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import type WebViewRuntime from "../../Type/WebViewRuntime.js";

// Sends one `cocoon:request` through Mountain's generic reverse bridge and
// returns the ext-host reply.
export default async (
	Runtime: WebViewRuntime,
	Method: string,
	Payload: unknown,
): Promise<any> => {
	const { Invoke } = Runtime.Dependencies;

	try {
		return await Invoke("MountainIPCInvoke", {
			method: Channel.CocoonRequest,

			params: [Method, Payload],
		});
	} catch {
		return undefined;
	}
};
