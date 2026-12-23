/**
 * # Element/Sky/Source/Function/Polyfill/Host.ts: one accessor for the route-selected host invoke.
 *
 * @module Function/Polyfill/Host
 *
 * ## Contract
 *
 * - `HostInvoke() -> HostInvokeFn | undefined`: returns the bridge-installed
 *   host's `Invoke` port (`globalThis.__LAND_HOST__?.Invoke`) when present,
 *   otherwise the Tauri invoke accessor (`Polyfill/Tauri.ts`).
 * - The returned function keeps the host object as its receiver, so a host
 *   whose `Invoke` reads `this` still works.
 *
 * ## Limits
 *
 * - Reads `__LAND_HOST__` at call time; a page that never installs the Sky
 *   bridge falls back to Tauri.
 * - Covers the invoke port only; event subscriptions go through
 *   `Renderer.Listen` in `Sky/Bridge.ts`.
 */

import { TauriInvoke } from "./Tauri.js";

/** A command-shaped host invoke. */
export type HostInvokeFn = <T = unknown>(
	Command: string,

	Args?: Record<string, unknown>,
) => Promise<T>;

/** The bridge-installed host invoke, or the Tauri invoke outside the host seam. */
export function HostInvoke(): HostInvokeFn | undefined {
	try {
		const Host = (
			globalThis as unknown as {
				__LAND_HOST__?: { Invoke?: HostInvokeFn };
			}
		).__LAND_HOST__;

		if (Host && typeof Host.Invoke === "function") {
			return <T = unknown>(
				Command: string,

				Args?: Record<string, unknown>,
			): Promise<T> => Host!.Invoke!(Command, Args);
		}
	} catch {
		/* fall through to Tauri */
	}

	return TauriInvoke() as HostInvokeFn | undefined;
}
