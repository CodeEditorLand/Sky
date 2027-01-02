/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Bridge/InvokeMountainWithRetry.ts: sends one idempotent `MountainIPCInvoke` call with bounded retries; never throws.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Bridge/InvokeMountainWithRetry
 */

import {
	Sleep,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";

import HostInvoke from "../../../../../Polyfill/Host.js";

/**
 * Sends one idempotent `MountainIPCInvoke` call with bounded retries.
 * Returns whether an attempt succeeded; never throws.
 */
export default async (
	Method: string,

	Params: unknown,

	Attempts = 3,
): Promise<boolean> => {
	for (let Attempt = 0; Attempt < Attempts; Attempt += 1) {
		try {
			const Tauri = HostInvoke();

			if (typeof Tauri !== "function") return false;

			await Tauri("MountainIPCInvoke", {
				method: Method,
				params: Params,
			});

			return true;
		} catch {
			if (Attempt + 1 < Attempts) {
				await Sleep(SystemClock, 200 * (Attempt + 1));
			}
		}
	}

	return false;
};
