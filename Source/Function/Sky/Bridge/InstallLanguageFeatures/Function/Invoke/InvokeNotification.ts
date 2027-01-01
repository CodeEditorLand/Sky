/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Invoke/InvokeNotification.ts: fires a fire-and-forget Mountain IPC call for release/lifecycle notifications.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Invoke/InvokeNotification
 */

import type LanguageFeatureRuntime from "../../Type/LanguageFeatureRuntime.js";

/** Fire-and-forget Mountain IPC call for release/lifecycle notifications. */
export default (
	Runtime: LanguageFeatureRuntime,

	Method: string,

	Payload: Record<string, unknown>,
): void => {
	void Runtime.Invoke("MountainIPCInvoke", {
		method: Method,
		params: [Payload],
	}).catch(() => {});
};
