/**
 * # Sky/Source/Workbench/BrowserProxy/Services/Proxy.ts: Mountain services proxy for the BrowserProxy workbench.
 *
 * @module Workbench/BrowserProxy/Services/Proxy
 *
 * ## Contract
 *
 * - Installs `window.__MOUNTAIN_PROXY__` with `available` (whether a Tauri
 *   invoke function exists), `services()` (the live `__CEL_SERVICES__` bag),
 *   `invoke(Command, Args?)` (direct Tauri command), `mountain(Method, Params)`
 *   (`MountainIPCInvoke`), `request(Method, Payload)` (`cocoon:request` via
 *   `MountainIPCInvoke`) and `notify(Method, Payload)` (`cocoon:notify`).
 * - Records `land:browserproxy:proxy:installed` when the global is installed.
 * - Every method resolves `undefined` instead of throwing when Tauri invoke or
 *   the target bridge is unavailable.
 *
 * ## Limits
 *
 * - Does not wrap individual workbench services or intercept `window.vscode`
 *   calls; callers use `services()` and the invoke helpers directly.
 * - The proxy object is installed once per page; a later module evaluation
 *   keeps the existing object.
 */

import { TauriInvoke } from "../../../Function/Polyfill/Tauri.js";

/** One `MountainIPCInvoke` wire call. */
type MountainInvoke = (
	Command: string,
	Args?: unknown,
) => Promise<unknown>;

/** Structural shape of the installed proxy. */
interface MountainProxy {
	readonly available: boolean;
	invoke(Command: string, Args?: unknown): Promise<unknown>;
	mountain(Method: string, Params?: unknown[]): Promise<unknown>;
	notify(Method: string, Payload?: unknown): Promise<unknown>;
	request(Method: string, Payload?: unknown): Promise<unknown>;
	services(): unknown;
}

/** Call one Tauri command, resolving `undefined` when invoke is absent. */
const CallTauri = async (
	Command: string,
	Args?: unknown,
): Promise<unknown> => {
	try {
		const Invoke = TauriInvoke();

		if (!Invoke) return undefined;

		return await Invoke(Command, Args);
	} catch {
		return undefined;
	}
};

/** Build the proxy object bound to the current Tauri runtime. */
const BuildProxy = (): MountainProxy => ({
	available: typeof TauriInvoke() === "function",

	invoke: (Command: string, Args?: unknown) => CallTauri(Command, Args),

	mountain: (Method: string, Params: unknown[] = []) =>
		CallTauri("MountainIPCInvoke", { method: Method, params: Params }),

	notify: (Method: string, Payload?: unknown) =>
		CallTauri("MountainIPCInvoke", {
			method: "cocoon:notify",

			params: [Method, Payload],
		}),

	request: (Method: string, Payload?: unknown) =>
		CallTauri("MountainIPCInvoke", {
			method: "cocoon:request",

			params: [Method, Payload],
		}),

	services: () => (globalThis as any).__CEL_SERVICES__,
});

try {

	if (
		typeof window !== "undefined" &&
		(window as any).__MOUNTAIN_PROXY__ === undefined
	) {
		(window as any).__MOUNTAIN_PROXY__ = BuildProxy();

		performance.mark("land:browserproxy:proxy:installed");
	}
} catch {
	/* the workbench may run without performance or a writable window */
}

export default {};
