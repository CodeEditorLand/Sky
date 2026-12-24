/**
 * # Sky/Source/Function/Polyfill/Tauri/Function/InvokeMountain.ts: invoke one Mountain method with positional parameters.
 *
 * @module Function/Polyfill/Tauri/Function/InvokeMountain
 */

import TauriInvoke from "./TauriInvoke.js";

/** Invoke one Mountain method with its positional parameter array. */
export default (async <T>(
	Method: string,

	Parameters: unknown[],
): Promise<T> => {
	const Call = TauriInvoke();

	if (!Call) {
		throw new Error(`Tauri invoke not available for method: ${Method}`);
	}

	return (await Call("MountainIPCInvoke", {
		method: Method,
		params: Parameters,
	})) as T;
});
