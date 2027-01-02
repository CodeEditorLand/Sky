/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Bridge/NotifyCocoon.ts: sends one `cocoon:notify` through Mountain's generic reverse bridge.
 *
 * @module Bridge/InstallEditorOperations/Function/Bridge/NotifyCocoon
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

/** Sends one `cocoon:notify` through Mountain's generic reverse bridge. */
export default (
	Runtime: EditorOperationsRuntime,

	Method: string,

	Payload: unknown,
): void => {
	try {
		const { Invoke } = Runtime.Dependencies;

		Invoke("MountainIPCInvoke", {
			method: Channel.CocoonNotify,
			params: [Method, Payload],
		}).catch(() => {});
	} catch {
		/* swallow - reverse bridge may be unavailable */
	}
};
