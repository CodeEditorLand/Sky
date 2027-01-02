/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/ModelContent/SendFullContent.ts: sends the full model text as the fallback `sky:model:contentChanged` payload.
 *
 * @module Bridge/InstallEditorOperations/Function/ModelContent/SendFullContent
 */

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

/** Sends the full model text as the fallback payload. */
export default (
	Runtime: EditorOperationsRuntime,

	Ed: any,

	URI: string,

	Version: number,
) => {
	const { Invoke } = Runtime.Dependencies;

	try {
		Invoke("MountainIPCInvoke", {
			method: "sky:model:contentChanged",
			params: [
				{
					content:
						Ed?.getModel?.()?.getValue?.() ?? "",
					uri: URI,
					version: Version,
				},
			],
		}).catch(() => {});
	} catch {
		/* swallow */
	}
};
