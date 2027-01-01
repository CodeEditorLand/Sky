/**
 * # Sky/Source/Function/Polyfill/Host/Function/HostInvoke.ts: one accessor for the route-selected host invoke.
 *
 * @module Function/Polyfill/Host/Function/HostInvoke
 */

import TauriInvoke from "../../Tauri/Function/TauriInvoke.js";
import type HostInvokeFunction from "../Type/HostInvokeFn.js";

/** The bridge-installed host invoke, or the Tauri invoke outside the host seam. */
export default (): HostInvokeFunction | undefined => {
	try {
		const Host = (
			globalThis as unknown as {
				__LAND_HOST__?: { Invoke?: HostInvokeFunction };
			}
		).__LAND_HOST__;

		if (Host && typeof Host.Invoke === "function") {
			return <T = unknown>(
				Command: string,

				Args?: Record<string, unknown>,
			): Promise<T> => Host!.Invoke!(Command, Args);
		}
	} catch {
		/* swallow-policy: justified expected host probe fallback to Tauri */
	}

	return TauriInvoke() as HostInvokeFunction | undefined;
};
