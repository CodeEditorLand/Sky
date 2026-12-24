/**
 * # Sky/Source/Function/Polyfill/Tauri/Function/Invoke.ts: invoke a Tauri command or a Mountain wire.
 *
 * @module Function/Polyfill/Tauri/Function/Invoke
 */

import TauriInvoke from "./TauriInvoke.js";

/**
 * Invoke a Tauri command (or a `prefix:method` Mountain wire through
 * `MountainIPCInvoke`).
 */
export default (async <T>(
	Command: string,

	Args: unknown = {},
): Promise<T> => {
	const Call = TauriInvoke();

	if (!Call) {
		throw new Error(`Tauri invoke not available for command: ${Command}`);
	}

	if (Command.includes(":")) {
		return (await Call("MountainIPCInvoke", {
			method: Command,
			params: Args,
		})) as T;
	}

	return (await Call(Command, Args)) as T;
});
