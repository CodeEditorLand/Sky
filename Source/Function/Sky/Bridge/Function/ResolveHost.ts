/**
 * # Sky/Source/Function/Sky/Bridge/Function/ResolveHost.ts: resolves the bridge-provided host installed on globalThis.
 *
 * @module Bridge/Function/ResolveHost
 */

import type RendererBridge from "../Interface/RendererBridge.js";

import Host_Global from "../Value/HostGlobal.js";

/** Resolve the bridge-provided host installed on `globalThis`, or `undefined` before install. */
export default function ResolveHost(): RendererBridge | undefined {

	try {
		const Host = (globalThis as any)[Host_Global];

		return Host && typeof Host.Invoke === "function"
			? (Host as RendererBridge)

			: undefined;
	} catch {
		/* swallow-policy: justified expected host probe fallback */
		return undefined;
	}
}
