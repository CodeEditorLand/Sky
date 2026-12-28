/**
 * # Sky/Source/Function/Polyfill/Tauri/Function/InvokeMountain.ts: invoke one Mountain method with positional parameters.
 *
 * @module Function/Polyfill/Tauri/Function/InvokeMountain
 */

import { Origin } from "@codeeditorland/common/Target/Function/Origin.js";

import TauriInvoke from "./TauriInvoke.js";

/** Invoke one Mountain method with its positional parameter array. */
export default async <T>(
	Method: string,

	Parameters: unknown[],
): Promise<T> => {

	const Call = TauriInvoke();

	if (!Call) {
		throw new Error(`Tauri invoke not available for method: ${Method}`);
	}

	return (await Call("MountainIPCInvoke", {
		// Typed origin stamp: Sky's renderer shell is the Wind ingress.
		Origin: Origin.Wind,
		method: Method,
		params: Parameters,
	})) as T;
};
