/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Bridge/MountainEffect.ts: runs one Mountain Track effect through the `DispatchFrontendCommand` Tauri command.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Bridge/MountainEffect
 */

import {
	Sleep,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";

import HostInvoke from "../../../../../Polyfill/Host.js";

/** Runs one Mountain Track effect through the `DispatchFrontendCommand` Tauri command. */
export default async (
	Method: string,

	Argument: unknown,
): Promise<{ ok: boolean; value?: any }> => {
	for (let Attempt = 0; Attempt < 2; Attempt += 1) {
		try {
			const Tauri = HostInvoke();

			if (typeof Tauri !== "function") return { ok: false };

			return {
				ok: true,

				value: await Tauri("DispatchFrontendCommand", {
					Argument,

					Command: Method,

					argument: Argument,

					command: Method,
				}),
			};
		} catch {
			if (Attempt === 0) {
				await Sleep(SystemClock, 250);
			}
		}
	}

	return { ok: false };
};
