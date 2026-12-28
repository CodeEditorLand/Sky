/**
 * # Sky/Source/Function/Polyfill/Tauri/Function/Invoke.ts: invoke a Tauri command or a Mountain wire.
 *
 * @module Function/Polyfill/Tauri/Function/Invoke
 */

import { Origin } from "@codeeditorland/common/Target/Function/Origin.js";

import TauriInvoke from "./TauriInvoke.js";

/**
 * Invoke a Tauri command (or a `prefix:method` Mountain wire through
 * `MountainIPCInvoke`).
 */
export default async <T>(
	Command: string,

	Args: unknown = {},
): Promise<T> => {

	const Call = TauriInvoke();

	if (!Call) {
		throw new Error(`Tauri invoke not available for command: ${Command}`);
	}

	if (Command.includes(":")) {
		return (await Call("MountainIPCInvoke", {
			// Typed origin stamp: Sky's renderer shell is the Wind ingress.
			Origin: Origin.Wind,
			method: Command,
			params: Args,
		})) as T;
	}

	return (await Call(Command, Args)) as T;
};
