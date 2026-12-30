/**
 * # Sky/Source/Function/Sky/Bridge/Function/ResolveTauriInvoke.ts: resolves a Tauri invoke through the shared accessor.
 *
 * @module Bridge/Function/ResolveTauriInvoke
 */

import TauriInvoke from "../../../Polyfill/Tauri/Function/TauriInvoke.js";

import type RendererBridgeInvoke from "../Type/RendererBridgeInvoke.js";

/**
 * Resolve a Tauri invoke through the one shared Tauri accessor
 * (`Polyfill/Tauri.ts`), or `undefined` outside Tauri.
 */
export default (): RendererBridgeInvoke | undefined => {

	try {
		const Invoke = TauriInvoke();

		return Invoke ? (Invoke as RendererBridgeInvoke) : undefined;
	} catch {
		/* swallow-policy: justified expected host probe fallback */
		return undefined;
	}
};
